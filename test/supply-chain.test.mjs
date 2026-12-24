// The rules of docs/adr/0056-supply-chain-rules.md: what keeps a fresh or tampered release out of CI and out of what
// users install. A change to one of these is a change to the rule, so it starts in the ADR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
