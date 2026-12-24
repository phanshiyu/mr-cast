# Security

## Reporting a vulnerability

Report it privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Please do not open a public issue. Fixes go into the latest release only, so upgrade with `mr-cast upgrade` to get them.

## Dependencies

[ADR 56](docs/adr/0056-supply-chain-rules.md) records these rules, and `test/supply-chain.test.mjs` holds them.

### What gets in

- Renovate, pnpm and Cargo take only releases at least 7 days old, transitive packages included (`renovate.json`, `pnpm-workspace.yaml`, `.cargo/config.toml`). pnpm also refuses a version published with weaker proof of origin than an earlier one (`trustPolicy: no-downgrade`).
- A security fix does not wait. Renovate opens it at once at the lowest fixed version, past any limit on open pull requests, and adds that exact version to `minimumReleaseAgeExclude`. For a crate it turns Cargo's age check off for the one update.
- Minor and patch updates, lock file maintenance and action digests merge themselves once `ci-ok` passes. Major updates wait for a review.
- Every package in `pnpm-lock.yaml` comes from the npm registry with a sha512 integrity, under its own name unless `package.json` declares an alias, and `pnpm audit signatures` checks the registry's signature on each. Every crate comes from crates.io.
- Dependency install scripts do not run (`allowBuilds` in `pnpm-workspace.yaml`, and npm 11.19 and later skip them for users). mr-cast needs none of them.
- CI checks for advisories with `pnpm audit` and cargo-deny, which also fails on a yanked crate, and a daily audit of main adds `npm audit` on the shrinkwrap. A pull request fails only on what its base does not have ([ADR 40](docs/adr/0040-advisories-do-not-block-their-fix.md)).
- On a pull request, a comment lists the packages added, removed and updated. A new install or build script, or lost provenance or trusted publishing, fails CI until it is accepted with a reason in `.github/dependency-exceptions.json`.
- Everything CI downloads is pinned: actions by commit; rustup-init, cargo-deny and driftwall by sha256; the voice models and onnxruntime that mr-cast downloads by sha256. Two downloads have no sum of ours: rustup checks the Rust toolchain against that release's own manifest, and actions/setup-node fetches Node.

### What users get

- The direct runtime dependencies are exact versions, and the package ships an `npm-shrinkwrap.json` written from `pnpm-lock.yaml`, so `npm install -g` gets the tree CI tested. A fix in a transitive package reaches those users only in a new release. pnpm and yarn ignore the shrinkwrap.
- No runtime dependency has a binary per platform, since npm would unpack all of them from the shrinkwrap. CI fails an install that holds a package for another platform, or one nothing depends on.
- The `publish` job, which holds the id-token npm trusts, runs none of the repository's code: it publishes the tarball another job built, with scripts off.

### When a security fix is blocked

A fix can need more than Renovate lifts by itself:

- A second package it pulls in is younger than 7 days: add that `name@version` to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`, or for crates run `cargo update -p <crate> --config 'resolver.incompatible-publish-age="allow"'`.
- It was published without the provenance earlier versions had: read the release, then add `name@version` to `trustPolicyExclude` with a comment saying why.
- The dependency report fails: add the entry it names to `.github/dependency-exceptions.json` with a reason.

Each of these is a line in the pull request's diff. Remove it once the next release no longer needs it.

## Repository settings these rules rely on

These are set on GitHub and npm, not in the repository.

| Setting | What breaks if it changes |
| --- | --- |
| The `prod` environment accepts only the `main` branch. | A workflow on any branch could read `RELEASE_PUSH_KEY` and push to main past `ci-ok`, or publish to npm. |
| Actions must be pinned to a full commit SHA (**Settings → Actions → General**). | A tag someone moves could run new code in CI. A workflow that uses a tag fails while the setting is on. |
| The `main` ruleset requires `ci-ok`, with only repository admins and deploy keys on the bypass list. | Without the check, Renovate's auto-merge would merge untested updates. Any deploy key with write access gets past it, so keep only the release key. |
| The npm trusted publisher names `phanshiyu/mr-cast`, `publish.yml` and the `prod` environment. | Renaming the workflow or the environment makes the publish fail until npm is updated. |
| Dependabot alerts are on, and the Renovate app can read them. | Renovate stops raising security fixes from GitHub's alerts; it still uses OSV. |

## Setting up Renovate

Renovate runs as the hosted Renovate GitHub App (github.com/apps/renovate), installed on this repository. It reads `renovate.json` in the repository root, so there is no workflow or token to set up. Its pull requests start CI like any other.

### Repository settings for auto-merge

1. **Settings → General → Pull Requests**: select **Allow auto-merge**. Optionally also select **Automatically delete head branches**.
2. **Settings → Rules → Rulesets → New ruleset → New branch ruleset**:
   - Name it `main`, set **Enforcement status** to **Active**, and under **Target branches** choose **Add target → Include default branch**.
   - Under **Bypass list**, choose **Add bypass → Repository admin**, so that your own pushes to `main` still go through.
   - Select **Require status checks to pass**, choose **Add checks**, and add `ci-ok`. It passes only when every CI job passes. The check appears in the list after CI has run once.
   - Leave **Require a pull request before merging** cleared. Auto-merge needs only the required check.
   - Choose **Create**.
3. The Renovate app opens the **Dependency Dashboard** issue and the first pull requests on its next run. Check its run logs at developer.mend.io.
