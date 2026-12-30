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

The same script the workflow runs. No provenance is generated. Needs Node 24, npm 11.5.1 or later, and an npm account with two-factor authentication.

Create the tag on the merged commit and push it, start from a fresh clone, check out that tag, and make sure you are **not** logged in to npm (`npm logout`). Then:

```bash
bash scripts/release-local.sh v3.2.0             # dry run, publishes nothing
bash scripts/release-local.sh v3.2.0 --publish   # real publish
```

The script stops at the first failure. It:

1. removes `release/` and the `dist/` and `.turbo/` folders under `packages/`;
2. checks Node and npm, a clean working tree, that `HEAD` is the commit of the tag, that origin has the same tag, that `packages/` holds no file ignored by git other than `node_modules/` and `dist/`, and that no npm `tag` setting is present;
3. installs, builds, and runs the typecheck, lint and test scripts;
4. checks the tag against the versions, `repository.url` and the ranges between our packages, then packs and refuses a tarball that holds `.env`, `*.pem` or `*.key` files;
5. does `npm publish --dry-run`. With `--publish` it then asks you to `npm login` (after all third-party code has run), publishes, and logs out.
