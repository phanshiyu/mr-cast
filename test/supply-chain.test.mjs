// The rules of docs/adr/0056-supply-chain-rules.md: what keeps a fresh or tampered release out of CI and out of what
// users install. A change to one of these is a change to the rule, so it starts in the ADR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { parse } from 'yaml';

// A commented-out line runs nothing, so in a workflow or an action no assertion may be met by one.
function read(file) {
  const text = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  return file.endsWith('.yml') ? text.replace(/(^|[ \t])#.*$/gm, '$1') : text;
}
const renovate = JSON.parse(read('renovate.json'));
// Parsed, so a list written on one line, or in other quotes, is read as pnpm reads it.
const workspace = parse(read('pnpm-workspace.yaml'));

test('every release waits 7 days: Renovate, pnpm and Cargo, transitive packages too', () => {
  assert.equal(renovate.minimumReleaseAge, '7 days');
  assert.equal(renovate.minimumReleaseAgePackageManagerSync, true);
  assert.equal(renovate.internalChecksFilter, 'strict');
  assert.deepEqual(
    (renovate.packageRules ?? []).filter((rule) => 'minimumReleaseAge' in rule),
    [],
  );
  assert.equal(renovate.lockFileMaintenance.minimumReleaseAge, undefined);
  assert.equal(workspace.minimumReleaseAge, 10080);
  assert.notEqual(workspace.minimumReleaseAgeStrict, false);
  for (const key of ['trustLockfile', 'trustPolicyIgnoreAfter', 'dangerouslyAllowAllBuilds']) {
    assert.equal(workspace[key], undefined, key);
  }
  const cargo = read('.cargo/config.toml');
  assert.match(cargo, /^\[registry\]\nglobal-min-publish-age = "7 days"$/m);
  assert.match(cargo, /^\[resolver\]\nincompatible-publish-age = "deny"$/m);
  assert.ok(read('.github/workflows/ci.yml').includes('|\\.cargo/|'), 'a change to it runs the Rust jobs');
});

test('only an exact version gets past the wait or the trust check in pnpm', () => {
  // pnpm also takes several exact versions of one package, `name@1.0.1 || 1.0.2`.
  const version = String.raw`\d+\.\d+\.\d+(-[\w.-]+)?(\+[\w.-]+)?`;
  const exact = new RegExp(String.raw`^(@[\w.-]+/)?[\w.-]+@${version}( \|\| ${version})*$`);
  for (const key of ['minimumReleaseAgeExclude', 'trustPolicyExclude']) {
    const entries = workspace[key] ?? [];
    assert.ok(Array.isArray(entries), key);
    for (const entry of entries) assert.match(entry, exact, key);
  }
  assert.equal(workspace.trustPolicy, 'no-downgrade');
  assert.equal(workspace.blockExoticSubdeps, true);
  assert.equal(workspace.strictDepBuilds, true);
});

test('a security fix opens at once, takes the lowest fixed version, and no limit holds it', () => {
  const alerts = renovate.vulnerabilityAlerts;
  assert.deepEqual(alerts.schedule, ['at any time']);
  assert.equal(alerts.minimumReleaseAge, null);
  assert.equal(alerts.vulnerabilityFixStrategy, 'lowest');
  assert.equal(alerts.prConcurrentLimit, undefined);
  assert.equal(renovate.osvVulnerabilityAlerts, true);
  assert.equal(renovate.toolSettings.minimumReleaseAgeExcludeSecurityUpdates, true);
  assert.equal(renovate.prConcurrentLimit, 0);
});

const actionFiles = () =>
  ['.github/workflows', '.github/actions'].flatMap((dir) =>
    fs
      .readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
      .filter((file) => file.endsWith('.yml'))
      .map((file) => `${dir}/${file}`),
  );

test('every action is pinned by its full commit, and nothing downloaded is piped into a shell', () => {
  for (const file of actionFiles()) {
    const text = read(file);
    for (const [, used] of text.matchAll(/^\s*(?:- )?uses: (\S+)/gm)) {
      if (!used.startsWith('./')) assert.match(used, /@[0-9a-f]{40}$/, `${file}: ${used}`);
    }
    assert.doesNotMatch(text, /(curl|wget)\b.*\|\s*(sudo\s+)?(ba|z)?sh\b/, file);
  }
});

test('no dependency may run a script when it is installed', () => {
  for (const [name, allowed] of Object.entries(workspace.allowBuilds)) assert.equal(allowed, false, name);
  for (const key of ['onlyBuiltDependencies', 'neverBuiltDependencies']) assert.equal(workspace[key], undefined, key);
});

test('rustup comes from one release and is checked by sha256 before it runs', () => {
  const rust = read('.github/actions/rust/action.yml');
  assert.match(rust, /RUSTUP_VERSION: '\d+\.\d+\.\d+'/);
  assert.match(rust, /static\.rust-lang\.org\/rustup\/archive\/\$RUSTUP_VERSION\//);
  assert.equal([...rust.matchAll(/sha=[0-9a-f]{64}\b/g)].length, 5);
  assert.ok(rust.indexOf('sha256sum -c') < rust.indexOf('"./rustup-init$exe" -y'));
  assert.match(rust, /rustup toolchain install --no-self-update/);
});

test('driftwall comes from a release checked by sha256, never from its own postinstall', () => {
  const { scripts, devDependencies } = JSON.parse(read('package.json'));
  for (const name of ['arch', 'arch:update']) assert.match(scripts[name], /^node scripts\/driftwall-binary\.mjs && /);
  assert.equal(workspace.allowBuilds.driftwall, false);
  const script = read('scripts/driftwall-binary.mjs');
  assert.ok(script.includes(`const VERSION = '${devDependencies.driftwall}';`));
  assert.ok(script.indexOf('sha256(archive) !== expected') < script.indexOf("execFileSync('tar'"));
  for (const hook of ['driftwall-session-start.sh', 'driftwall-stop-lint.sh']) {
    assert.match(read(`.claude/hooks/${hook}`), /node scripts\/driftwall-binary\.mjs/);
  }
});

const publish = read('.github/workflows/publish.yml');
/** Each publish.yml job's text, by name. */
const jobs = Object.fromEntries(
  publish
    .slice(publish.indexOf('\njobs:\n'))
    .split(/\n(?= {2}[\w-]+:\n)/)
    .slice(1)
    .map((text) => [text.match(/^ {2}([\w-]+):/)[1], text]),
);

test('the job that holds the id-token runs none of the repository or its dependencies', () => {
  const job = jobs.publish;
  assert.doesNotMatch(job, /actions\/checkout@|uses: \.\/|\b(pnpm|cargo|node scripts)\b|npm (install|ci|run|pack)\b/);
  assert.match(job, /npm publish "\$RUNNER_TEMP\/package\/mr-cast\.tgz" --access public --ignore-scripts/);
  assert.ok(job.includes(`node-version: '${read('.nvmrc').trim()}'`));
  for (const [name, text] of Object.entries(jobs)) {
    if (name !== 'publish') assert.doesNotMatch(text, /^ +id-token:/m, name);
  }
});

test('the jobs in the prod environment run only from main, under every trigger', () => {
  // The environment also accepts only main (a repository setting, SECURITY.md). workflow_run and schedule run the
  // default branch's ref; workflow_dispatch can name any branch, so each condition checks it.
  const inProd = Object.keys(jobs).filter((name) => /environment: prod/.test(jobs[name]));
  assert.deepEqual(inProd, ['publish', 'dependency-push']);
  assert.match(
    jobs.publish,
    /\(\(github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main' && !inputs\.dependencies\) \|\| \(github\.event\.workflow_run\.conclusion == 'success' && github\.event\.workflow_run\.event == 'push'\)\)"\n/,
  );
  assert.match(
    jobs['dependency-push'],
    /needs: dependency-plan\n {4}if: needs\.dependency-plan\.outputs\.release == 'true'\n/,
  );
  assert.match(jobs['dependency-plan'], /if: >-\n {6}github\.ref == 'refs\/heads\/main' && \(/);
  assert.match(publish, /workflow_run:\n {4}workflows: \[CI\]\n {4}types: \[completed\]\n {4}branches: \[main\]/);
});

test('the engine takes only crates.io crates, a yanked one fails, and every ignored advisory says why', () => {
  const deny = read('engine/deny.toml');
  assert.match(deny, /^yanked = "deny"$/m);
  assert.match(deny, /^unmaintained = "all"$/m);
  assert.match(deny, /^unknown-registry = "deny"$/m);
  assert.match(deny, /^unknown-git = "deny"$/m);
  assert.doesNotMatch(deny, /allow-git|allow-registry/);
  for (const [entry] of deny.matchAll(/^ {2}\{ id = .*$/gm)) assert.match(entry, /reason = ".{20,}"/);
});

test('CI and the daily audit check the crates and the registry signatures, with cargo-deny checked by sha256', () => {
  for (const file of ['.github/workflows/ci.yml', '.github/workflows/audit.yml']) {
    const text = read(file);
    assert.match(text, /pnpm audit signatures/, file);
    assert.match(text, /config engine\/deny\.toml --format json check advisories/, file);
  }
  assert.match(read('.github/workflows/ci.yml'), /config engine\/deny\.toml check sources/);
  const action = read('.github/actions/cargo-deny/action.yml');
  assert.match(action, /SHA256: [0-9a-f]{64}$/m);
  assert.ok(action.indexOf('sha256sum -c') < action.indexOf('tar -xzf'));
});

test('deny.toml holds only what these rules name, so no other form of exception slips in', () => {
  const lines = read('engine/deny.toml')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  // The licence table is pinned whole, so a new licence or exception is a change to this test too.
  const ignored = /^\{ id = "RUSTSEC-\d{4}-\d{4}", reason = "[^"\\]{20,}" \},$/;
  assert.deepEqual(
    lines.filter((line) => !ignored.test(line)),
    [
      '[advisories]',
      'yanked = "deny"',
      'unmaintained = "all"',
      'ignore = [',
      ']',
      '[sources]',
      'unknown-registry = "deny"',
      'unknown-git = "deny"',
      '[graph]',
      'targets = [',
      '"aarch64-apple-darwin",',
      '"x86_64-apple-darwin",',
      '"x86_64-unknown-linux-gnu",',
      '"aarch64-unknown-linux-gnu",',
      '"x86_64-pc-windows-msvc",',
      '"wasm32-unknown-unknown",',
      ']',
      '[licenses]',
      'allow = [',
      '"0BSD",',
      '"Apache-2.0",',
      '"BSD-2-Clause",',
      '"BSD-3-Clause",',
      '"BSL-1.0",',
      '"ISC",',
      '"MIT",',
      '"MPL-2.0",',
      '"Unicode-3.0",',
      '"Unlicense",',
      '"Zlib",',
      ']',
      'exceptions = [{ crate = "merman-elk-layered", allow = ["EPL-2.0"] }]',
    ],
  );
  assert.deepEqual(
    lines.slice(lines.indexOf('ignore = [') + 1, lines.indexOf(']', lines.indexOf('ignore = ['))),
    lines.filter((line) => ignored.test(line)),
  );
});

test('a pull request shows its dependency changes, and only a job that runs no repository code can write', () => {
  const ci = read('.github/workflows/ci.yml');
  const block = (name, next) => ci.slice(ci.indexOf(`\n  ${name}:\n`), ci.indexOf(`\n  ${next}:\n`));
  const reporting = block('dependencies', 'dependency-comment');
  assert.match(reporting, /node scripts\/dependency-report\.mjs base \. /);
  assert.doesNotMatch(reporting, /: write$/m);
  const comment = block('dependency-comment', 'render');
  assert.doesNotMatch(comment, /actions\/checkout@|uses: \.\/|\b(node|pnpm|npm|cargo)\b/);
  assert.equal(ci.match(/: write$/gm).length, 1);
  // It runs only when the report was written, and is told by an output what the report says.
  assert.match(comment, /needs\.dependencies\.outputs\.changed != ''/);
  assert.doesNotMatch(comment, /\bgrep\b/);
  assert.match(reporting, /pnpm install --frozen-lockfile --ignore-scripts/);
  assert.match(comment, /^ {6}pull-requests: write$/m);
  assert.match(ci, /needs: \[[^\]]*\bdependencies\b[^\]]*\]/);
});

test('every accepted dependency exception says why', () => {
  const exceptions = JSON.parse(read('.github/dependency-exceptions.json'));
  assert.deepEqual(Object.keys(exceptions).sort(), ['lost-provenance', 'new-build-script']);
  for (const entries of Object.values(exceptions)) {
    for (const [id, reason] of Object.entries(entries)) {
      assert.match(id, /^(npm|cargo):.+@\d+\.\d+\.\d+/);
      assert.ok(reason.length > 20, id);
    }
  }
});

test('ci-ok needs every job that checks something, and passes a skipped one only where it is named', () => {
  const { jobs } = parse(read('.github/workflows/ci.yml'));
  const { needs, steps } = jobs['ci-ok'];
  const checking = Object.keys(jobs).filter((name) => !['ci-ok', 'dependency-comment'].includes(name));
  assert.deepEqual([...needs].sort(), checking.sort());
  const passes = (results) =>
    spawnSync('bash', ['-e', '-c', steps[0].run], { env: { PATH: process.env.PATH, RESULTS: JSON.stringify(results) } })
      .status === 0;
  const all = Object.fromEntries(needs.map((job) => [job, { result: 'success' }]));
  assert.ok(passes(all));
  const skippable = ['rust', 'engine-platforms', 'dependencies'];
  for (const job of needs) {
    assert.equal(passes({ ...all, [job]: { result: 'skipped' } }), skippable.includes(job), `${job} skipped`);
    assert.equal(passes({ ...all, [job]: { result: 'failure' } }), false, `${job} failed`);
  }
});
