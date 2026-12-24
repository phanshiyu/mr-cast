# 56. Wait a week, ship the tree CI tested, and publish from a job that runs nothing else

- Status: Accepted
- Date: 2026-12-24
- Amends: [40](0040-advisories-do-not-block-their-fix.md), [41](0041-release-dependency-updates-from-ci.md)

## Context

Renovate merges its minor and patch updates once CI passes, and CI releases them (ADR 41), so nobody looks at a
dependency before users get it. A review of that path on 2026-12-24 found:

- Renovate waited 3 days, but lock file maintenance could bring in a transitive package published minutes earlier.
- An `npm install` of mr-cast resolved every caret range again, so users could get versions CI never saw.
- The `publish` job, which holds the id-token npm trusts, installed every dependency and ran the builds before
  publishing.
- CI piped sh.rustup.rs into sh, and driftwall's postinstall downloaded a binary with no checksum.
- Nothing audited `Cargo.lock`, so four yanked crates went unnoticed, and a crate update never made a release.
- tract had published five advisories that neither audit listed yet.

## Decision

The person who runs the repository asked for dependencies that stay current without letting a compromised release
through. The rules, each held by a test in `test/supply-chain.test.mjs`:

**A week's wait, everywhere.** Renovate, pnpm (`minimumReleaseAge`) and Cargo (`registry.global-min-publish-age`) take
only releases at least 7 days old. pnpm and Cargo apply it to every package they resolve, so lock file maintenance keeps
its automerge. pnpm also has `trustPolicy: no-downgrade`.

**Security fixes skip the wait.** Renovate opens them at once at the lowest fixed version and adds that exact version to
pnpm's `minimumReleaseAgeExclude`. For a crate, Renovate turns Cargo's age check off for the one `cargo update` that
moves it. SECURITY.md says what to do when a fix needs more than that.

**Users get the tree CI tested.** The direct runtime dependencies are exact. The package ships an `npm-shrinkwrap.json`
that `scripts/shrinkwrap.mjs` writes from `pnpm-lock.yaml` at pack time, so there is no second lock file to keep. It
leaves out optional peers, which npm would not install either. npm reads a dependency's shrinkwrap only when the registry
says there is one, so CI installs the tarball through a small local registry. The check fails on a package that is
missing, is under another name or version, is for another platform, or that no installed package depends on. The package
job no longer runs `npm audit`: users get the versions of `pnpm-lock.yaml`, which the audit job checks, and the daily
audit runs `npm audit` on the shrinkwrap.

**No package with a binary per platform at runtime.** npm unpacks every entry of a dependency's shrinkwrap, whatever
platform it is for. With esbuild in it, an install took 26 packages of esbuild binaries, 284 MB more. The CLI needed
esbuild to bundle two modules of `src/`, so `scripts/build-cli.mjs` now bundles them when the package is packed, and
esbuild is a dev dependency. A checkout still bundles them from source.

**Publishing runs nothing.** A read-only job builds and packs. The `publish` job downloads the tarball and runs
`npm publish --ignore-scripts`, with no checkout and no install. It runs only when npm lacks the version. The dependency
release's plan queues in a group of its own, so a publish cannot push a waiting security release out of the queue.

**Downloads are checked.** rustup-init, cargo-deny and the driftwall binary come from one release each, checked by
sha256. driftwall's own postinstall no longer runs. Actions are pinned by commit.

**Crates are audited.** cargo-deny checks advisories, yanked and unmaintained crates, and that every crate is from
crates.io. A pull request fails only on what its base does not have, as ADR 40 does for npm; the daily audit of main
reports the rest. Both audits run `pnpm audit signatures`, and a test keeps non-registry entries out of
`pnpm-lock.yaml`. It reads the file with a YAML parser, the `yaml` package, so it sees what pnpm sees. A name or version
must be one that cannot leave its folder or its registry URL, and a package may stand under another's name only when
`package.json` declares the alias.

**A pull request shows what it brings in.** A job lists the packages added, removed and updated, and fails on a new
install or build script and on lost provenance or trusted publishing. A crate runs at build time through a build script,
a procedural macro, or as something either is built from. `.github/dependency-exceptions.json` accepts one,
with its reason. A second job, with `pull-requests: write` and no repository code, posts the list as a comment.

**A crate update makes a release.** `dependency-plan` compares `engine/Cargo.lock` too, since the engine binaries and
the player's wasm are built from it.

## Consequences

Good:
- A release that is pulled within a week of publishing never reaches CI or users, security fixes apart.
- A compromised build dependency can spoil a tarball but cannot publish with the id-token.
- A security fix to a crate now reaches npm.
- Installs are no bigger for carrying a shrinkwrap.

Bad:
- Ordinary updates arrive a week late.
- Users who install with npm get transitive fixes only through a release. pnpm and yarn ignore a shrinkwrap, so their
  users resolve the ranges below the pinned direct dependencies themselves.
- A new install script or lost provenance stops an automatic merge until someone reads it.
- The jobs that read the lock file (the dependency report, the release plan and the daily audit) now install the dev
  dependencies first, with no dependency script run. None of them holds write access to the code.
- A dependency that declares an alias of its own fails the lock file test until `package.json` declares it too.
- Moving rustup, cargo-deny or driftwall means updating a sha256 by hand.
- The Rust toolchain and Node have no sum of ours: rustup checks against the release's own manifest, and
  actions/setup-node fetches Node.

## Alternatives considered

- `bundledDependencies`: npm would ship the tree inside the tarball, with mermaid's size.
- No shrinkwrap: it would have avoided the extra esbuild binaries too, but users would get whatever is newest in each
  transitive range.
- Bundling Mermaid into one file at build time: it drops most of the transitive packages, but a clone would need a
  second code path, and the tarball about a hundred licence notices.
- A committed `npm-shrinkwrap.json`: a second lock file that npm would resolve on its own, not the tree CI tested.
- A limit on open Renovate pull requests: any limit counts the ones waiting for a review, and they had already stalled
  every other update at 3.
