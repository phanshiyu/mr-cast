import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildTimeCrates,
  dependencyChanges,
  packagesToLookUp,
  report,
  violations,
} from '../scripts/lib/dependency-report.mjs';
import { packageFacts } from '../scripts/lib/registry-facts.mjs';

const lock = (versions) => `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      a:
        specifier: ${versions.a}
        version: ${versions.a}
    devDependencies:
      tool:
        specifier: ${versions.tool}
        version: ${versions.tool}

packages:

  a@${versions.a}:
    resolution: {integrity: sha512-a}

  tool@${versions.tool}:
    resolution: {integrity: sha512-t}

snapshots:

  a@${versions.a}: {}

  tool@${versions.tool}: {}
`;

const cargo = (serde) => `[[package]]
name = "serde"
version = "${serde}"
source = "registry+https://github.com/rust-lang/crates.io-index"

[[package]]
name = "ours"
version = "0.1.0"
`;

const side = (a, tool, serde) => ({
  manifest: JSON.stringify({ dependencies: { a } }),
  lock: lock({ a, tool }),
  cargoLock: cargo(serde),
});

const groups = dependencyChanges(side('1.0.0', '1.0.0', '1.0.0'), side('1.0.1', '2.0.0', '1.0.1'));
const plain = { runsCode: false, provenance: false, trustedPublisher: false };
const facts = (overrides = {}) => new Map(packagesToLookUp(groups).map((id) => [id, { ...plain, ...overrides[id] }]));

test('the report splits what users install from the tools, and leaves our own crates out', () => {
  assert.deepEqual(
    Object.values(groups).map((changes) => changes.map((c) => c.name)),
    [['a'], ['serde'], ['tool']],
  );
  assert.deepEqual(packagesToLookUp(groups), [
    'cargo:serde@1.0.0',
    'cargo:serde@1.0.1',
    'npm:a@1.0.0',
    'npm:a@1.0.1',
    'npm:tool@1.0.0',
    'npm:tool@2.0.0',
  ]);
});

test('a new install script and lost provenance need a person; a script it already had does not', () => {
  const found = violations(
    groups,
    facts({
      'npm:a@1.0.1': { runsCode: true },
      'npm:tool@1.0.0': { runsCode: true, provenance: true },
      'npm:tool@2.0.0': { runsCode: true },
      'cargo:serde@1.0.0': { trustedPublisher: true },
    }),
  );
  assert.deepEqual(
    found.map((v) => [v.kind, v.id]),
    [
      ['new-build-script', 'npm:a@1.0.1'],
      ['lost-provenance', 'cargo:serde@1.0.1'],
      ['lost-provenance', 'npm:tool@2.0.0'],
    ],
  );
  const accepted = { 'new-build-script': { 'npm:a@1.0.1': 'read it' } };
  assert.equal(violations(groups, facts({ 'npm:a@1.0.1': { runsCode: true } }), accepted).length, 0);
});

test('a change with nothing to accept says so, and no change says only that', () => {
  assert.match(report(groups, facts(), []), /No new install or build script, and no lost provenance\./);
  const none = dependencyChanges(side('1.0.0', '1.0.0', '1.0.0'), side('1.0.0', '1.0.0', '1.0.0'));
  assert.equal(report(none, new Map(), []), '## Dependency changes\n\nNo dependency changes.');
});

test('a crate runs at build time through a build script, a build dependency or a procedural macro', () => {
  const crate = (name, kind = 'lib') => ({ id: name, name, version: '1.0.0', targets: [{ kind: [kind] }] });
  const node = (id, deps = {}) => ({
    id,
    deps: Object.entries(deps).map(([pkg, kind]) => ({ pkg, dep_kinds: [{ kind }] })),
  });
  const metadata = {
    packages: [
      crate('engine'),
      crate('scripted', 'custom-build'),
      crate('cc'),
      crate('under-cc'),
      crate('derive', 'proc-macro'),
      crate('syn'),
      crate('serde'),
      crate('criterion'),
    ],
    resolve: {
      nodes: [
        node('engine', { scripted: null, derive: null, serde: null, criterion: 'dev' }),
        node('scripted', { cc: 'build', serde: null }),
        node('cc', { 'under-cc': null }),
        node('under-cc'),
        node('derive', { syn: null }),
        node('syn'),
        node('serde'),
        node('criterion'),
      ],
    },
  };
  assert.deepEqual(
    [...buildTimeCrates(metadata)].sort(),
    ['cc', 'derive', 'scripted', 'syn', 'under-cc'].map((name) => `${name}@1.0.0`),
  );
});

test('a name or version from a lock file cannot write Markdown of its own', () => {
  const name = 'x`|<img src=x>\n## [y](https://e.com) @someone';
  const change = { ecosystem: 'cargo', name, from: [], to: ['1.0.0 <b> @them'], before: [] };
  const all = { 'Rust crates built into the engine': [change] };
  const facts = new Map([[`cargo:${name}@${change.to[0]}`, { ...plain, runsCode: true }]]);
  const text = report(all, facts, violations(all, facts));
  assert.doesNotMatch(text, /^## \[y\]/m);
  // What is outside a code span is Markdown.
  assert.doesNotMatch(text.replace(/`[^`\n]*`/g, ''), /(?<!\\)<b>|@them/);
  // Inside a code span nothing is markup, so the name only has to stay inside its span and its table cell.
  for (const line of text.split('\n').filter((l) => l.includes('img'))) {
    assert.match(line, /^(\| |- )`(cargo:)?x'\\\|<img src=x> ## \[y\]\(https:\/\/e\.com\) @someone(@1[^`]*)?`/);
  }
});

test('a registry is asked only about a real name and version', async () => {
  for (const id of ['npm:..@1.0.0', 'npm:a@1.0.0/../x', 'cargo:a?x@1.0.0', 'cargo:a@1.0']) {
    await assert.rejects(packageFacts([id], new Set()), /not a package name/, id);
  }
});

/** dependency-report.mjs on a base and a head that hold the same three files. */
function run(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mr-cast-report-'));
  try {
    fs.mkdirSync(path.join(dir, 'engine'));
    for (const [file, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, file), text);
    const output = path.join(dir, 'output');
    fs.writeFileSync(output, '');
    const script = fileURLToPath(new URL('../scripts/dependency-report.mjs', import.meta.url));
    const { status } = spawnSync(process.execPath, [script, dir, dir, path.join(dir, 'report.md')], {
      env: { ...process.env, GITHUB_OUTPUT: output },
    });
    return { status, output: fs.readFileSync(output, 'utf8') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('the script says as a job output whether anything changed, and nothing when it could not report', () => {
  const { manifest, lock: text, cargoLock } = side('1.0.0', '1.0.0', '1.0.0');
  const files = { 'package.json': manifest, 'pnpm-lock.yaml': text, 'engine/Cargo.lock': cargoLock };
  assert.deepEqual(run(files), { status: 0, output: 'changed=false\n' });
  assert.deepEqual(run({ 'package.json': manifest }), { status: 2, output: '' });
});
