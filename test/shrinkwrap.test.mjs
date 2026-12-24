import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseLock, snapshotKey } from '../scripts/lib/pnpm-lock.mjs';
import { installProblems, shrinkwrap } from '../scripts/lib/shrinkwrap.mjs';

const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('package.json'));
const lockText = read('pnpm-lock.yaml');

/** What Node loads for `name` from the package at `from`: the nearest node_modules on the way up. */
function resolve(packages, from, name) {
  for (let at = from; at; at = at.slice(0, Math.max(0, at.lastIndexOf('/node_modules/')))) {
    if (packages[`${at}/node_modules/${name}`]) return packages[`${at}/node_modules/${name}`];
  }
  return packages[`node_modules/${name}`];
}

test('every direct runtime dependency is pinned to one version', () => {
  for (const [name, spec] of Object.entries(manifest.dependencies)) assert.match(spec, /^\d+\.\d+\.\d+$/, name);
});

test('from every package in the shrinkwrap, each dependency loads the version pnpm-lock.yaml gave it', () => {
  const { packages } = shrinkwrap(manifest, lockText);
  const { snapshots } = parseLock(lockText);
  const wanted = (entries) =>
    Object.entries(entries ?? {}).map(([name, version]) => [name, snapshotKey(name, version).split('(')[0]]);
  let checked = 0;
  const seen = new Set();
  const { packages: locked } = parseLock(lockText);
  const walk = (at, key) => {
    const snapshot = snapshots[key];
    const edges = { ...snapshot?.dependencies, ...snapshot?.optionalDependencies };
    // An optional peer is not installed for the package that only says it can use it.
    for (const [name, meta] of Object.entries(locked[key.split('(')[0]]?.peerDependenciesMeta ?? {})) {
      if (String(meta.optional) === 'true') delete edges[name];
    }
    for (const [name, id] of wanted(edges)) {
      const found = resolve(packages, at, name);
      assert.ok(found, `${at} cannot load ${name}`);
      assert.equal(`${found.name ?? name}@${found.version}`, id, `${at} loads ${name}`);
      checked++;
      const childKey = snapshotKey(name, edges[name]);
      const path = Object.keys(packages).find((p) => packages[p] === found);
      if (!seen.has(`${path} ${childKey}`)) {
        seen.add(`${path} ${childKey}`);
        walk(path, childKey);
      }
    }
  };
  const { dependencies } = parseLock(lockText).importers['.'];
  for (const name of Object.keys(manifest.dependencies)) {
    walk(`node_modules/${name}`, snapshotKey(name, dependencies[name].version));
  }
  assert.ok(checked > 100);
});

const lock = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      a:
        specifier: 1.0.0
        version: 1.0.0
      c:
        specifier: 2.0.0
        version: 2.0.0

packages:

  a@1.0.0:
    resolution: {integrity: sha512-a}

  b@1.0.0:
    resolution: {integrity: sha512-b}
    os: [linux]
    cpu: [x64]

  c@1.0.0:
    resolution: {integrity: sha512-c1}

  c@2.0.0:
    resolution: {integrity: sha512-c2}
    engines: {node: '>=18'}

snapshots:

  a@1.0.0:
    dependencies:
      c: 1.0.0
    optionalDependencies:
      b: 1.0.0

  b@1.0.0: {}

  c@1.0.0: {}

  c@2.0.0: {}
`;

test('a second version of a package goes under the one that needs it, and a platform build stays optional', () => {
  const out = shrinkwrap({ name: 'p', version: '1.0.0', dependencies: { a: '1.0.0', c: '2.0.0' } }, lock).packages;
  assert.equal(out['node_modules/c'].version, '2.0.0');
  assert.deepEqual(out['node_modules/c'].engines, { node: '>=18' });
  assert.equal(out['node_modules/a/node_modules/c'].version, '1.0.0');
  assert.deepEqual(out['node_modules/b'], {
    version: '1.0.0',
    resolved: 'https://registry.npmjs.org/b/-/b-1.0.0.tgz',
    integrity: 'sha512-b',
    optional: true,
    os: ['linux'],
    cpu: ['x64'],
  });
});

test('a dependency that is not the exact locked version stops the shrinkwrap', () => {
  assert.throws(() => shrinkwrap({ name: 'p', version: '1.0.0', dependencies: { a: '^1.0.0' } }, lock), /exact/);
});

const linux = { platform: 'linux', arch: 'x64', libc: 'glibc' };
const pkg = { name: 'p', version: '1.0.0', dependencies: { a: '1.0.0', c: '2.0.0' } };
const installed = (changes = {}) => {
  const tree = {
    'node_modules/a': { name: 'a', version: '1.0.0', dependencies: { c: '^1' }, optionalDependencies: { b: '*' } },
    'node_modules/a/node_modules/c': { name: 'c', version: '1.0.0' },
    'node_modules/b': { name: 'b', version: '1.0.0', os: ['linux'], cpu: ['x64'] },
    'node_modules/c': { name: 'c', version: '2.0.0' },
    ...changes,
  };
  return new Map(Object.entries(tree).filter(([, manifest]) => manifest));
};
const problems = (changes, platform = linux) => installProblems(shrinkwrap(pkg, lock), installed(changes), platform);

test('an install that differs from the shrinkwrap is reported, but not another platform left out', () => {
  assert.deepEqual(problems(), []);
  assert.deepEqual(problems({ 'node_modules/b': null }, { platform: 'darwin', arch: 'arm64' }), []);
  assert.deepEqual(
    problems({ 'node_modules/a/node_modules/c': null, 'node_modules/c': { name: 'c', version: '2.0.1' } }),
    ['node_modules/a/node_modules/c is missing, not c@1.0.0', 'node_modules/c is c@2.0.1, not c@2.0.0'],
  );
});

test('another package under a locked name and version is reported', () => {
  assert.deepEqual(problems({ 'node_modules/c': { name: 'evil', version: '2.0.0' } }), [
    'node_modules/c is evil@2.0.0, not c@2.0.0',
  ]);
});

test('a package that is not for this platform, not locked or that nothing needs is reported, locked or not', () => {
  // The shrinkwrap holds b, and npm unpacked it on a Mac: the download this check is here to stop.
  assert.deepEqual(problems({}, { platform: 'darwin', arch: 'arm64' }), ['node_modules/b is not for darwin-arm64']);
  assert.deepEqual(problems({ 'node_modules/d': { name: 'd', version: '1.0.0' } }), [
    'node_modules/d is d@1.0.0, which the shrinkwrap does not hold',
  ]);
  // a only says it can use b, as an optional peer.
  const peer = { name: 'a', version: '1.0.0', dependencies: { c: '^1' }, peerDependencies: { b: '*' } };
  assert.deepEqual(problems({ 'node_modules/a': { ...peer, peerDependenciesMeta: { b: { optional: true } } } }), [
    'node_modules/b is installed, and no installed package depends on it',
  ]);
});

test('an optional peer is left out of the shrinkwrap', () => {
  const text = lock
    .replace(
      '  a@1.0.0:\n    resolution: {integrity: sha512-a}\n',
      (entry) =>
        `${entry}    peerDependencies:\n      t: '*'\n    peerDependenciesMeta:\n      t:\n        optional: true\n`,
    )
    .replace('      b: 1.0.0\n', '      b: 1.0.0\n      t: 1.0.0\n')
    .replace(
      '  c@1.0.0:\n    resolution',
      '  t@1.0.0:\n    resolution: {integrity: sha512-t}\n\n  c@1.0.0:\n    resolution',
    );
  const { packages } = shrinkwrap(pkg, text);
  assert.equal(packages['node_modules/t'], undefined);
  assert.ok(packages['node_modules/b']);
});

const variants = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      x:
        specifier: 1.0.0
        version: 1.0.0
      y:
        specifier: 1.0.0
        version: 1.0.0

packages:

  p@1.0.0:
    resolution: {integrity: sha512-p}

  q@1.0.0:
    resolution: {integrity: sha512-q1}

  q@2.0.0:
    resolution: {integrity: sha512-q2}

  x@1.0.0:
    resolution: {integrity: sha512-x}

  y@1.0.0:
    resolution: {integrity: sha512-y}

snapshots:

  p@1.0.0(q@1.0.0):
    dependencies:
      q: 1.0.0

  p@1.0.0(q@2.0.0):
    dependencies:
      q: 2.0.0

  q@1.0.0: {}

  q@2.0.0: {}

  x@1.0.0:
    dependencies:
      p: 1.0.0(q@1.0.0)
      q: 1.0.0

  y@1.0.0:
    dependencies:
      p: 1.0.0(q@2.0.0)
      q: 2.0.0
`;

test('one version with two sets of peers is placed twice, so each loads the peer pnpm gave it', () => {
  const root = { name: 'r', version: '1.0.0', dependencies: { x: '1.0.0', y: '1.0.0' } };
  const { packages } = shrinkwrap(root, variants);
  assert.equal(packages['node_modules/q'].version, '1.0.0');
  assert.equal(packages['node_modules/y/node_modules/q'].version, '2.0.0');
  assert.ok(packages['node_modules/y/node_modules/p']);
});

/** The test lock with `a` depending on `name`, resolved to `id`. */
const depending = (name, id) =>
  lock
    .replace('    dependencies:\n      c: 1.0.0\n', `    dependencies:\n      c: 1.0.0\n      ${name}: '${id}'\n`)
    .replace(
      '  a@1.0.0:\n    resolution',
      `  '${id}':\n    resolution: {integrity: sha512-e}\n\n  a@1.0.0:\n    resolution`,
    )
    .concat(`\n  '${id}': {}\n`);

test('a scoped alias is installed under its own name, from the real package', () => {
  const entry = shrinkwrap(pkg, depending('alias', '@s/real@1.0.0')).packages['node_modules/alias'];
  assert.equal(entry.name, '@s/real');
  assert.equal(entry.resolved, 'https://registry.npmjs.org/@s/real/-/real-1.0.0.tgz');
});

test('a name or version that could leave its folder or its URL stops the shrinkwrap', () => {
  for (const [name, id] of [
    ['..', 'e@1.0.0'],
    ['e', '..@1.0.0'],
    ['e', '@../e@1.0.0'],
    ['e', 'e@1.0.0-..'],
    ['e', 'e@1.0.0?x'],
  ]) {
    assert.throws(() => shrinkwrap(pkg, depending(name, id)), /not a package name/, `${name} ${id}`);
  }
});
