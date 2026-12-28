// Installs a packed mr-cast the way a user does, `npm install -g` from a registry, and fails unless every package
// installed is the name and version the tarball's npm-shrinkwrap.json holds, is for this platform and is one that
// another installed package depends on (docs/adr/0056-supply-chain-rules.md).
//   node scripts/check-shrinkwrap-install.mjs <package.tgz> <install prefix>
// npm reads a dependency's shrinkwrap only when the registry says it has one, which a bare tarball install does not. So
// this serves the tarball as a published package on 127.0.0.1 and redirects every other request to the npm registry.

import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { commandData } from './lib/escape.mjs';
import { installProblems } from './lib/shrinkwrap.mjs';

const [tarball, prefix] = process.argv.slice(2);
if (!tarball || !prefix) {
  console.error('usage: node scripts/check-shrinkwrap-install.mjs <package.tgz> <install prefix>');
  process.exit(2);
}

const bytes = readFileSync(tarball);
const inside = (file) => JSON.parse(execFileSync('tar', ['-xzOf', tarball, `package/${file}`], { encoding: 'utf8' }));
const manifest = inside('package.json');
const locked = inside('npm-shrinkwrap.json');

const server = http.createServer((request, response) => {
  const url = decodeURIComponent(request.url);
  const origin = `http://127.0.0.1:${server.address().port}`;
  if (url === `/${manifest.name}`) {
    const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
    const dist = { tarball: `${origin}/packed.tgz`, integrity };
    response.setHeader('content-type', 'application/json');
    response.end(
      JSON.stringify({
        name: manifest.name,
        'dist-tags': { latest: manifest.version },
        versions: { [manifest.version]: { ...manifest, _hasShrinkwrap: true, dist } },
      }),
    );
  } else if (url === '/packed.tgz') {
    response.end(bytes);
  } else {
    // The slash after the host is part of the fixed text, so no request can name another host.
    response.writeHead(302, { location: `https://registry.npmjs.org/${request.url.slice(1)}` });
    response.end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
try {
  const registry = `http://127.0.0.1:${server.address().port}`;
  const args = [
    'install',
    '-g',
    '--prefix',
    prefix,
    '--registry',
    registry,
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    manifest.name,
  ];
  const { stdout } = await promisify(execFile)('npm', args);
  process.stdout.write(stdout);
} finally {
  server.close();
}

const root = path.join(prefix, 'lib', 'node_modules', manifest.name);
const installed = new Map();
/** Every package under the node_modules of the package at `at`, and under theirs. */
function walk(at) {
  const folder = path.join(root, at, 'node_modules');
  if (!existsSync(folder)) return;
  const names = readdirSync(folder).filter((name) => !name.startsWith('.'));
  for (const name of names.flatMap((n) =>
    n.startsWith('@') ? readdirSync(path.join(folder, n)).map((s) => `${n}/${s}`) : n,
  )) {
    const next = `${at ? `${at}/` : ''}node_modules/${name}`;
    const file = path.join(root, next, 'package.json');
    if (existsSync(file)) installed.set(next, JSON.parse(readFileSync(file, 'utf8')));
    walk(next);
  }
}
walk('');
const libc = process.report.getReport().header.glibcVersionRuntime ? 'glibc' : 'musl';
const problems = installProblems(locked, installed, { platform: process.platform, arch: process.arch, libc });
for (const problem of problems) {
  console.error(`::error title=The install does not match the shrinkwrap::${commandData(problem)}`);
}
if (!problems.length) console.log(`The installed tree holds ${installed.size} packages, as locked.`);
process.exitCode = problems.length ? 1 : 0;
