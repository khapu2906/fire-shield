#!/usr/bin/env bash
# Release from a tag. Usage: bash scripts/release-local.sh vX.Y.Z [--publish]
# Without --publish nothing is published. The publish workflow runs this same script. See docs/releasing.md.
set -euo pipefail

die() { echo "release: $*" >&2; exit 1; }

usage='usage: bash scripts/release-local.sh vX.Y.Z [--publish]'
[ $# -ge 1 ] && [ $# -le 2 ] || die "$usage"
[ $# -eq 1 ] || [ "$2" = --publish ] || die "$usage"

cd "$(dirname "$0")/.."
# Remove the old output first, so no later failure can leave a previous plan behind.
rm -rf release

export TAG="$1" CI=true TURBO_FORCE=true
url=$(git remote get-url origin)
url=${url%/}
url=${url%.git}
name=${url##*/}
owner=${url%/*}
owner=${owner##*[/:]}
export GITHUB_REPOSITORY="$owner/$name"
unset PUBLISH

publish=${2:-}
if [ -n "$publish" ] && npm whoami >/dev/null 2>&1; then
  die 'you are logged in to npm. Run "npm logout" first: install, build and test must not run next to your token.'
fi

node scripts/release.mjs check

# dist/ is ignored by git, so the clean-tree check cannot see leftovers in it.
find packages -name node_modules -prune -o -type d -name dist -prune -exec rm -rf {} +

if [ -f package.json ]; then
  npm ci
  npm run build
  npm run typecheck --if-present
  npm run lint --if-present
  npm test
else
  # No root package.json: every package installs on its own, core first.
  for dir in packages/core packages/*; do
    if [ "$dir" = packages/core ] && [ -n "${core_done:-}" ]; then continue; fi
    [ -f "$dir/package.json" ] || continue
    echo "== $dir"
    (
      cd "$dir"
      npm ci
      npm run build
      npm run typecheck --if-present
      npm run lint --if-present
      npm test --if-present
    )
    [ "$dir" != packages/core ] || core_done=1
  done
fi

# Checks the source again (build and test must not have changed it), then packs.
node scripts/release.mjs pack
cp scripts/release.mjs release/
node release/release.mjs publish

if [ -z "$publish" ]; then
  echo "release: dry run finished, nothing was published. Add --publish to publish."
  exit 0
fi
if grep -q '"name"' release/plan.json; then
  echo "release: checks passed. Log in to npm to publish."
  trap 'npm logout || echo "release: npm logout failed, run it yourself" >&2' EXIT
  npm login
  PUBLISH=1 node release/release.mjs publish
fi
