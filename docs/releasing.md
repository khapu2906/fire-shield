# Releasing

Publishing runs from `.github/workflows/publish.yml` when a GitHub Release is **published**. Pushes and pull requests never publish.

## Tag convention

| Tag | Must match | Publishes |
|---|---|---|
| `vX.Y.Z` or `X.Y.Z` (e.g. `v3.2.0`) | version of `packages/core` | every package whose version is not on npm yet; all of those must have that same version |
| `<package-folder>-vX.Y.Z` (e.g. `express-v3.2.1`) | version of that package | only that package |

- A version already on npm is skipped, so a failed run can be re-run.
- Prerelease versions (`1.2.0-rc.1`) must be marked **Set as a pre-release** on the release; they are published with the dist-tag `next`, never `latest`.
- Packages are published in dependency order. Any failing check stops the run before anything is published.
- The workflow file used is the one in the tagged commit.

## Release steps

1. Bump the versions in `package.json` (and lockfiles) through a pull request and merge it.
2. On GitHub: Releases, Draft a new release, create the tag on that commit, Publish release.

## One-time setup on npmjs.com (trusted publishing, no token)

For **each** package: package page, Settings, Trusted publishing, GitHub Actions.

- Organization or user: `khapu2906`
- Repository: `fire-shield`
- Workflow filename: `publish.yml`
- Environment name: leave empty
- Allowed actions: tick `npm publish`

The first publish must happen within 2 days of saving the configuration, otherwise it expires and has to be created again. npm does not validate the fields on save.
After one successful release: Settings, Publishing access, "Require two-factor authentication and disallow tokens", Update Package Settings.

A package that has never been published cannot be configured this way; publish its first version from your machine.

## Publishing from your machine (while GitHub Actions is unavailable)

Same checks, same script. Needs Node 24 (npm 11.5.1 or later) and `npm login` with two-factor authentication. No provenance is generated.

Start from a fresh clone at the release tag, then run in one `bash` shell:

```bash
set -e
export CI=true TAG=v3.2.0   # the release tag
npm ci
npm run build
npm run typecheck
npm run lint
npm test

mkdir -p release
awk '/<<.NODE.$/{f=1;next} /^ *NODE$/{f=0} f' .github/workflows/publish.yml > release/release.mjs
node release/release.mjs pack
DRY_RUN=1 node release/release.mjs publish
node release/release.mjs publish     # real publish
rm -rf release
```
