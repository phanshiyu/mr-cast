import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { newAdvisories, readAudit } from '../scripts/lib/audit.mjs';

const pnpmAudit = (...advisories) =>
  JSON.stringify({
    advisories: Object.fromEntries(
      advisories.map(([id, name, severity]) => [
        id,
        { id, github_advisory_id: `GHSA-${id}`, module_name: name, severity, title: `${name} flaw` },
      ]),
    ),
    metadata: {},
  });

const npmAudit = (...vulnerabilities) =>
  JSON.stringify({
    vulnerabilities: Object.fromEntries(
      vulnerabilities.map(([id, name, severity]) => [
        name,
        {
          name,
          via: [
            { source: id, name, severity, title: `${name} flaw`, url: `https://github.com/advisories/GHSA-${id}` },
            'other',
          ],
        },
      ]),
    ),
    metadata: {},
  });

test('a pull request that adds no advisory passes, however many main already has', () => {
  const base = readAudit(pnpmAudit([1, 'zod', 'high'], [2, 'fast-uri', 'moderate']));
  const head = readAudit(pnpmAudit([1, 'zod', 'high'], [2, 'fast-uri', 'moderate']));
  assert.deepEqual(newAdvisories(head, base), []);
});

test('the pull request that fixes an advisory passes', () => {
  const base = readAudit(pnpmAudit([1, 'zod', 'high']));
  assert.deepEqual(newAdvisories(readAudit(pnpmAudit()), base), []);
});

test('a pull request that makes a package newly vulnerable is stopped', () => {
  const base = readAudit(pnpmAudit([1, 'zod', 'high']));
  const head = readAudit(pnpmAudit([1, 'zod', 'high'], [3, 'left-pad', 'critical']));
  assert.deepEqual(
    newAdvisories(head, base).map((a) => a.name),
    ['left-pad'],
  );
});

test('a second advisory on a package that was already vulnerable counts as new', () => {
  const base = readAudit(pnpmAudit([1, 'zod', 'high']));
  const head = readAudit(pnpmAudit([1, 'zod', 'high'], [4, 'zod', 'moderate']));
  assert.equal(newAdvisories(head, base).length, 1);
});

test('low severity advisories do not count', () => {
  assert.equal(readAudit(pnpmAudit([5, 'tiny', 'low'])).size, 0);
});

test('npm audit output reads the same way as pnpm audit output', () => {
  const base = readAudit(npmAudit([1, 'zod', 'high']));
  const head = readAudit(npmAudit([1, 'zod', 'high'], [6, 'semver', 'moderate']));
  assert.deepEqual(
    newAdvisories(head, base).map((a) => a.name),
    ['semver'],
  );
  assert.equal(newAdvisories(head).length, 2);
});

test('an audit that did not run is an error, never a clean tree', () => {
  assert.throws(() => readAudit('ERR_PNPM_AUDIT_BAD_RESPONSE'), /no JSON/);
  assert.throws(() => readAudit(JSON.stringify({ error: { summary: 'getaddrinfo ENOTFOUND' } })), /ENOTFOUND/);
  assert.throws(() => readAudit('{}'), /no advisories/);
});

const cargoDeny = (...diagnostics) =>
  [
    'Downloading crates ...',
    ...diagnostics.map(([code, name, version, id]) =>
      JSON.stringify({
        type: 'diagnostic',
        fields: {
          code,
          severity: 'error',
          message: `${name} ${code}`,
          graphs: [{ Krate: { name, version } }],
          ...(id ? { advisory: { id } } : {}),
        },
      }),
    ),
    JSON.stringify({ type: 'summary', fields: { advisories: { errors: diagnostics.length } } }),
  ].join('\n');

test('a crate that is newly yanked or has a new advisory counts, one the base already had does not', () => {
  const base = readAudit(cargoDeny(['yanked', 'serde', '1.0.229'], ['unmaintained', 'paste', '1.0.15', 'RUSTSEC-1']));
  const head = readAudit(
    cargoDeny(
      ['yanked', 'serde', '1.0.230'],
      ['unmaintained', 'paste', '1.0.15', 'RUSTSEC-1'],
      ['vulnerability', 'image', '0.25.0', 'RUSTSEC-2'],
    ),
  );
  assert.deepEqual(
    newAdvisories(head, base).map((a) => [a.id, a.name]),
    [
      ['yanked', 'serde@1.0.230'],
      ['RUSTSEC-2', 'image'],
    ],
  );
  assert.equal(readAudit(cargoDeny()).size, 0);
});

test('a cargo-deny run that stopped before its summary never reads as clean', () => {
  const [, diagnostic] = cargoDeny(['yanked', 'serde', '1.0.229']).split('\n');
  assert.throws(() => readAudit(diagnostic), /did not run/);
  assert.throws(() => readAudit('error: failed to fetch the advisory database'), /did not run/);
});

/** audit-new.mjs run on one advisory whose text is whatever a registry says. */
function printed(advisory, ...flags) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mr-cast-audit-'));
  try {
    const file = path.join(dir, 'audit.json');
    fs.writeFileSync(file, JSON.stringify({ advisories: { 1: advisory }, metadata: {} }));
    const script = fileURLToPath(new URL('../scripts/audit-new.mjs', import.meta.url));
    return spawnSync(process.execPath, [script, file, ...flags], { encoding: 'utf8' }).stdout;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const hostile = {
  severity: 'high',
  module_name: 'a,b:c',
  github_advisory_id: 'GHSA-x',
  title: 'bad %0A\n::stop-commands::t\r::add-mask::x ##[error]y <img src=x> [z](https://e.com) @someone #1',
};

test('an advisory cannot write a workflow command into the log', () => {
  const output = printed(hostile);
  const commands = output.split(/[\r\n]+/).filter((line) => line.trimStart().startsWith('::'));
  assert.equal(commands.length, 1);
  assert.match(commands[0], /^::error title=high advisory in a%2Cb%3Ac::bad %250A /);
  assert.doesNotMatch(output, /##\[/);
});

test('an advisory puts no markup, link or mention into the issue', () => {
  const output = printed(hostile, '--plain');
  assert.equal(output.trim().split('\n').length, 2);
  assert.doesNotMatch(output, /(?<!\\)<img|(?<!\\)\[z|https:\/\/|@someone| #1/);
});
