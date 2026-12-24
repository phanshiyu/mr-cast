import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lockSourceProblems } from '../scripts/lib/lock-sources.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('every package in pnpm-lock.yaml comes from the npm registry with a sha512 integrity', () => {
  assert.deepEqual(lockSourceProblems(read('pnpm-lock.yaml'), JSON.parse(read('package.json'))), []);
});

test('no setting points the install at another registry', () => {
  assert.doesNotMatch(read('pnpm-workspace.yaml'), /registry|registries/i);
  assert.equal(fs.existsSync(new URL('../.npmrc', import.meta.url)), false);
});

const lock = (packages, specifier = '1.0.0') => `importers:

  .:
    packageManagerDependencies:
      pnpm:
        specifier: 1.0.0
        version: 1.0.0

packages:

  pnpm@1.0.0:
    resolution: {integrity: sha512-p}

---
lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      a:
        specifier: ${specifier}
        version: 1.0.0

packages:

${packages}
`;

const entry = (key, resolution = '{integrity: sha512-a}') => `  ${key}:\n    resolution: ${resolution}\n`;

test('a tarball, a git repository, a weak or missing checksum and a git request are each reported', () => {
  assert.deepEqual(lockSourceProblems(lock(entry('a@1.0.0'))), []);
  const cases = [
    [entry('a@1.0.0', "{integrity: sha512-a, tarball: 'https://example.com/a.tgz'}"), /resolved by tarball/],
    [entry('a@1.0.0', '{type: git, repo: https://example.com/a.git, commit: abc}'), /resolved by type, repo, commit/],
    [entry("'a@https://example.com/a.tgz'"), /not a name and a registry version/],
    [entry('a@1.0.0', '{integrity: sha1-a}'), /no sha512 integrity/],
    [entry('a@1.0.0', '{}'), /no sha512 integrity/],
  ];
  for (const [packages, message] of cases) assert.match(lockSourceProblems(lock(packages)).join(), message);
  assert.match(lockSourceProblems(lock(entry('a@1.0.0'), 'github:o/a')).join(), /asks for github:o\/a/);
});

test('the document that holds pnpm itself is checked too', () => {
  const tampered = lock(entry('a@1.0.0')).replace('{integrity: sha512-p}', '{tarball: x}');
  assert.match(lockSourceProblems(tampered).join(), /pnpm@1\.0\.0 is resolved by tarball/);
});

const registry = (...keys) => keys.map((key) => entry(key)).join('\n');
/** The lock above, with `a` depending on `name` at `value`, and a package entry for each of `keys`. */
const depending = (name, value, ...keys) =>
  `${lock(registry('a@1.0.0', ...keys))}\nsnapshots:\n\n  a@1.0.0:\n    dependencies:\n      ${name}: ${value}\n`;
const problems = (text, manifest) => lockSourceProblems(text, manifest).join('\n');

test('a quoted or nested request for something outside the registry is reported', () => {
  for (const specifier of ["'link:../x'", '"file:../x"', '"github:o/a"', 'o/a', '"a.tgz"']) {
    assert.match(problems(lock(entry('a@1.0.0'), specifier)), /asks for/, specifier);
  }
  for (const value of ['link:../x', "'file:../x'", '"https://example.com/b.tgz"']) {
    assert.match(problems(depending('b', value)), /not a registry version/, value);
  }
});

test('a config dependency is checked like any other, and a group this check does not know is refused', () => {
  const group = (name) =>
    lock(entry('a@1.0.0')).replace(
      'packageManagerDependencies:',
      `${name}:\n      c:\n        specifier: https://example.com/c.tgz\n        version: https://example.com/c.tgz\n    packageManagerDependencies:`,
    );
  assert.match(problems(group('configDependencies')), /c asks for https:/);
  assert.match(problems(group('otherDependencies')), /otherDependencies/);
});

test('a flow map is read as YAML, so a quoted key or a missing space hides nothing', () => {
  for (const resolution of [
    '{integrity: sha512-a, "tarball": https://example.com/a.tgz}',
    '{integrity: sha512-a,tarball: https://example.com/a.tgz}',
    "{'integrity': sha512-a, 'tarball': x}",
  ]) {
    assert.match(problems(lock(entry('a@1.0.0', resolution))), /resolved by tarball/, resolution);
  }
  assert.throws(() => lockSourceProblems(lock(entry('a@1.0.0', '{integrity: sha512-a'))), /pnpm-lock\.yaml/);
});

test('a name or version that could leave its folder or its URL is reported', () => {
  for (const key of ['..@1.0.0', "'@../a@1.0.0'", 'a@1.0.0-..', 'a@1.0.0..', 'a@1.0.0?x', 'a/../b@1.0.0']) {
    assert.match(problems(lock(entry(key))), /not a name and a registry version/, key);
  }
});

test('an alias passes only when package.json declares it', () => {
  const swapped = depending('left-pad', 'evil@1.0.0', 'evil@1.0.0');
  assert.match(problems(swapped), /left-pad is an alias of evil/);
  assert.match(problems(swapped, { dependencies: { 'left-pad': 'npm:other@^1' } }), /alias of evil/);
  assert.equal(problems(swapped, { dependencies: { 'left-pad': 'npm:evil@^1' } }), '');
  const scoped = depending('b', "'@s/real@1.0.0'", "'@s/real@1.0.0'");
  assert.equal(problems(scoped, { devDependencies: { b: 'npm:@s/real@1.0.0' } }), '');
});

test('a dependency with no package entry of its own is reported', () => {
  assert.match(problems(depending('b', '1.0.0')), /b@1\.0\.0, which has no package entry/);
});
