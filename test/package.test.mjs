// What an installed mr-cast can do with only its runtime dependencies. The two modules of src/ that the CLI runs are
// bundled when the package is packed (scripts/build-cli.mjs), so users do not install esbuild, whose 26 platform
// binaries an npm-shrinkwrap.json would all unpack (docs/adr/0056-supply-chain-rules.md).
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mr-cast-package-')));
const installed = path.join(temp, 'package');
const env = {
  ...process.env,
  XDG_CONFIG_HOME: path.join(temp, 'config'),
  XDG_CACHE_HOME: path.join(temp, 'cache'),
  XDG_STATE_HOME: path.join(temp, 'state'),
  CLAUDE_CONFIG_DIR: path.join(temp, 'claude'),
  MR_CAST_PROCS_SCAN: '0',
  MR_CAST_NO_UPDATE_CHECK: '1',
};

/** The package as a user has it: the shipped folders, the built modules and the runtime dependencies only. */
before(() => {
  for (const folder of ['bin', 'shared', 'src']) {
    fs.cpSync(path.join(ROOT, folder), path.join(installed, folder), { recursive: true });
  }
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(installed, 'package.json'));
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build-cli.mjs'), path.join(installed, 'dist/cli')]);
  for (const name of Object.keys(manifest.dependencies)) {
    const link = path.join(installed, 'node_modules', name);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(fs.realpathSync(path.join(ROOT, 'node_modules', name)), link, 'junction');
  }
});

after(() => fs.rmSync(temp, { recursive: true, force: true }));

test('esbuild is not a runtime dependency', () => {
  assert.equal(manifest.dependencies.esbuild, undefined);
});

test('an installed package checks that text fits', () => {
  const dir = path.join(temp, 'run');
  fs.mkdirSync(dir);
  const label = 'Extraordinarily_long_unbreakable_identifier_'.repeat(8);
  const scene = {
    type: 'graph',
    title: 'Carries wait for each other',
    nodes: [{ id: 'a', label }],
    edges: [],
    narration: 'x',
  };
  fs.writeFileSync(path.join(dir, 'storyboard.json'), JSON.stringify({ title: 't', scenes: [scene] }));
  fs.writeFileSync(path.join(dir, 'hunks.json'), '{}');
  const run = spawnSync(process.execPath, [path.join(installed, 'bin/mr-cast.mjs'), 'validate', '--dir', dir], {
    encoding: 'utf8',
    env,
  });
  const output = run.stdout + run.stderr;
  assert.doesNotMatch(output, /could not check/);
  assert.match(output, /scenes\[0\]\.nodes\[0\]\.label/);
  assert.equal(run.status, 1);
});

test('an installed package colours code', async () => {
  const { writeProps } = await import(pathToFileURL(path.join(installed, 'bin/lib/engine.mjs')).href);
  const lines = [{ type: 'add', text: 'const answer = 42;' }];
  const file = await writeProps(temp, {
    storyboard: { scenes: [] },
    hunks: { h1: { language: 'javascript', lines } },
  });
  const { highlight } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(highlight.hunks.h1[0].length > 1);
});
