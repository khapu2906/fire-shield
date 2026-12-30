// Release checks shared by .github/workflows/publish.yml and scripts/release-local.sh.
// Usage: node release.mjs check | pack | publish
// Env: TAG (release tag, for check and pack), GITHUB_REPOSITORY (owner/name, for pack),
//      PRERELEASE ("true"/"false", set by CI), PUBLISH=1 (publish for real; otherwise dry run)
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const OUT = resolve('release')
const fail = (msg) => { console.error(`::error::${msg}`); process.exit(1) }

const TAG_PATTERN = /^(?:([a-z][a-z0-9-]*)-v|v?)(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/

function parseTag() {
  const tag = process.env.TAG ?? ''
  const m = tag.match(TAG_PATTERN)
  if (!m) fail(`Tag "${tag}" must be vX.Y.Z (or X.Y.Z), or <package-folder>-vX.Y.Z`)
  return { tag, folder: m[1], version: m[2] }
}

// Trusted publishing needs npm 11.5.1. npm 10 also moves "latest" back to an older version without complaint.
function checkTools() {
  if (process.versions.node.split('.')[0] !== '24') fail(`Node 24 is required, this is ${process.versions.node}`)
  const npm = execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim()
  const [major, minor, patch] = npm.split('.').map((n) => parseInt(n, 10))
  if (!(major > 11 || (major === 11 && (minor > 5 || (minor === 5 && patch >= 1)))))
    fail(`npm 11.5.1 or later is required, this is ${npm}`)
  // A configured tag, even "latest", removes npm's refusal to move "latest" back to an older version.
  // "npm config list" prints the key only when the environment or an npmrc sets it.
  const tagged = execFileSync('npm', ['config', 'list'], { encoding: 'utf8' }).split('\n').find((l) => /^tag\s*=/.test(l))
  if (tagged) fail(`Remove the npm "tag" setting (npm_config_tag or an .npmrc) before releasing: ${tagged}`)
}

// Files git ignores are invisible to "git status" but npm packs them.
function checkIgnored() {
  const stray = git('ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z', '--', 'packages')
    .split('\0').filter((f) => f && !f.split('/').some((part) => part === 'node_modules' || part === 'dist'))
  if (stray.length) fail(`Files ignored by git could end up in a package, remove them or use a fresh clone:\n${stray.join('\n')}`)
}

function checkTarball(file) {
  const bad = execFileSync('tar', ['-tzf', join(OUT, file)], { encoding: 'utf8' }).split('\n')
    .filter((f) => /^(\.env(\..*)?|.*\.(pem|key))$/i.test(basename(f)))
  if (bad.length) {
    rmSync(OUT, { recursive: true, force: true })
    fail(`${file} holds files that must not be published:\n${bad.join('\n')}`)
  }
}

function git(...args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  } catch (e) {
    return fail(`git ${args.join(' ')} failed: ${e.stderr}`)
  }
}

// What gets published must be exactly the tagged commit that is on origin.
function checkSource() {
  const { tag } = parseTag()
  const dirty = git('status', '--porcelain', '--untracked-files=all', '--', '.', ':(exclude)release')
  if (dirty) fail(`The working tree is not clean:\n${dirty}`)
  checkIgnored()
  const head = git('rev-parse', 'HEAD')
  const local = git('rev-parse', '--verify', `refs/tags/${tag}^{commit}`)
  if (local !== head) fail(`HEAD ${head} is not the commit of tag ${tag} (${local})`)
  const refs = new Map(git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`)
    .split('\n').filter(Boolean).map((line) => line.split('\t').reverse()))
  const remote = refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`)
  if (!remote) fail(`Tag ${tag} is not on origin`)
  if (remote !== head) fail(`Tag ${tag} on origin points to ${remote}, HEAD is ${head}`)
}

// Just enough of semver for ranges between our own packages: *, x.y.z, ^ ~ >= > <= <, spaces and ||.
// Any other form returns false, so the release stops instead of guessing.
function satisfies(version, range) {
  const parse = (v) => {
    const m = String(v).match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/)
    return m && { n: [+m[1], +m[2], +m[3]], pre: m[4] ?? '' }
  }
  const compare = (a, b) => {
    for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return a.n[i] - b.n[i]
    if (a.pre === b.pre) return 0
    if (!a.pre || !b.pre) return a.pre ? -1 : 1
    return a.pre.localeCompare(b.pre, 'en', { numeric: true })
  }
  const v = parse(version)
  return String(range).split('||').some((set) => {
    const parts = set.trim().split(/\s+/)
    let samePre = false
    const ok = parts.every((part) => {
      if (part === '*') return true
      const [, op, rest] = part.match(/^(\^|~|>=|<=|>|<|=)?(.*)$/)
      const base = parse(rest)
      if (!base) return false
      if (base.pre && base.n.join('.') === v.n.join('.')) samePre = true
      const c = compare(v, base)
      if (op === '>=') return c >= 0
      if (op === '>') return c > 0
      if (op === '<=') return c <= 0
      if (op === '<') return c < 0
      if (op === '^') {
        const i = base.n[0] ? 0 : base.n[1] ? 1 : 2
        return c >= 0 && v.n.slice(0, i + 1).join('.') === base.n.slice(0, i + 1).join('.')
      }
      if (op === '~') return c >= 0 && v.n[0] === base.n[0] && v.n[1] === base.n[1]
      return c === 0
    })
    return ok && (!v.pre || samePre)
  })
}

function onNpm(spec) {
  try {
    return execFileSync('npm', ['view', spec, 'version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim() !== ''
  } catch (e) {
    if (String(e.stderr).includes('E404')) return false
    return fail(`npm view ${spec} failed: ${e.stderr}`)
  }
}

function findPackages(dir, depth = 0) {
  if (existsSync(join(dir, 'package.json'))) {
    const json = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    return json.private ? [] : [{ dir, json }]
  }
  if (depth > 1) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'node_modules')
    .flatMap((d) => findPackages(join(dir, d.name), depth + 1))
}

function pack() {
  rmSync(OUT, { recursive: true, force: true })
  checkTools()
  checkSource()
  const { tag, folder, version } = parseTag()
  const prerelease = version.includes('-')
  if (process.env.PRERELEASE && process.env.PRERELEASE !== String(prerelease))
    fail(`"Set as a pre-release" is ${process.env.PRERELEASE} but version ${version} says ${prerelease}`)

  const all = findPackages('packages')
  const byName = new Map(all.map((p) => [p.json.name, p]))
  const anchor = all.find((p) => basename(p.dir) === (folder ?? 'core'))
  if (!anchor) fail(`No publishable package in folder "${folder ?? 'core'}"`)
  if (anchor.json.version !== version)
    fail(`Tag ${tag} does not match ${anchor.json.name}@${anchor.json.version}`)

  const todo = (folder ? [anchor] : all).filter((p) => {
    const done = onNpm(`${p.json.name}@${p.json.version}`)
    if (done) console.log(`skip ${p.json.name}@${p.json.version}: already on npm`)
    return !done
  })

  const internalDeps = (p) =>
    Object.entries({ ...p.json.dependencies, ...p.json.peerDependencies, ...p.json.optionalDependencies })
      .filter(([name]) => byName.has(name))

  const ordered = []
  const seen = new Set()
  const visit = (p) => {
    if (seen.has(p)) return
    seen.add(p)
    for (const [name] of internalDeps(p)) if (todo.includes(byName.get(name))) visit(byName.get(name))
    ordered.push(p)
  }
  todo.forEach(visit)

  const repo = process.env.GITHUB_REPOSITORY
  if (!repo) fail('GITHUB_REPOSITORY (owner/name) is not set, so repository.url cannot be checked')
  const problems = []
  for (const p of ordered) {
    const id = `${p.json.name}@${p.json.version}`
    if (p.json.version !== version)
      problems.push(`${id} is unpublished but differs from tag ${tag}; release it with tag ${basename(p.dir)}-v${p.json.version}`)
    for (const [name, range] of internalDeps(p)) {
      const dep = byName.get(name)
      if (todo.includes(dep)) {
        if (!satisfies(dep.json.version, range))
          problems.push(`${id} needs ${name}@${range}, which does not include ${dep.json.version} from this release`)
      } else if (!onNpm(`${name}@${range}`)) problems.push(`${id} needs ${name}@${range}, which is not on npm`)
    }
    // Trusted publishing and provenance reject a missing or different repository.url.
    if (p.json.publishConfig?.tag) problems.push(`${id}: remove publishConfig.tag from package.json`)
    const url = String(p.json.repository?.url ?? p.json.repository ?? '')
    if (!url.toLowerCase().replace(/\.git$/, '').endsWith(`github.com/${repo.toLowerCase()}`))
      problems.push(`${id}: package.json repository.url must point to github.com/${repo}`)
  }
  if (problems.length) fail(`Nothing will be published:\n${problems.join('\n')}`)

  mkdirSync(OUT, { recursive: true })
  const plan = ordered.map((p) => {
    const out = execFileSync('npm', ['pack', '--json', '--pack-destination', OUT], { cwd: p.dir, encoding: 'utf8' })
    // npm 10 writes the file name of a scoped package with "@" and "/" in the JSON output.
    const file = JSON.parse(out)[0].filename.replace('@', '').replace('/', '-')
    checkTarball(file)
    return { name: p.json.name, version: p.json.version, file, distTag: prerelease ? 'next' : null }
  })
  writeFileSync(join(OUT, 'plan.json'), JSON.stringify(plan, null, 2))
  console.log(plan.length ? `to publish, in order:\n${plan.map((p) => `  ${p.name}@${p.version}`).join('\n')}` : 'nothing to publish')
}

function publish() {
  checkTools()
  const plan = JSON.parse(readFileSync(join(OUT, 'plan.json'), 'utf8'))
  for (const p of plan) {
    if (onNpm(`${p.name}@${p.version}`)) { console.log(`skip ${p.name}@${p.version}: already on npm`); continue }
    // Stable versions get no --tag: npm 11 then refuses to move "latest" back to an older version.
    const args = ['publish', join(OUT, p.file), '--access', 'public']
    if (p.distTag) args.push('--tag', p.distTag)
    if (process.env.PUBLISH !== '1') args.push('--dry-run')
    execFileSync('npm', args, { stdio: 'inherit' })
  }
}

const step = process.argv[2]
if (step === 'check') { checkTools(); checkSource() }
else if (step === 'pack') pack()
else if (step === 'publish') publish()
else fail('Usage: node release.mjs check | pack | publish')
