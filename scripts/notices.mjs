// Writes THIRD-PARTY-LICENSES.txt for the package being packed: every crate built into the engine and the player's
// renderer, every npm package that ships, and the fonts. prepack runs it, and CI's package job, which packs with
// --ignore-scripts, runs it itself. The file is generated, never committed.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allowedLicences, notices } from './lib/notices.mjs';
import { parseLock, shippedVersions } from './lib/pnpm-lock.mjs';
import { shippedRoots } from './lib/dependency-release.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const LICENCE_FILE = /^(licen[cs]e|copying|notice|unlicense|third[-_]party)/i;

/** The licence files of the package at `folder`, with those in its licence folders. */
function licenceTexts(folder, inside = '') {
  return readdirSync(path.join(folder, inside))
    .sort()
    .flatMap((name) => {
      const file = path.join(inside, name);
      if (!inside && !LICENCE_FILE.test(name)) return [];
      if (statSync(path.join(folder, file)).isDirectory()) return licenceTexts(folder, file);
      return [{ file, text: readFileSync(path.join(folder, file), 'utf8') }];
    });
}

const MIT = (who) => `The MIT License

Copyright (c) ${who}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

// Crates whose package on crates.io holds no licence file. A new one fails the run until it is looked at and added.
const WITHOUT_A_FILE = {
  'fdk-aac-sys': (authors) => MIT(authors),
  'nom-language': (authors) => MIT(authors),
  'openh264-sys2': () => 'BSD 2-Clause. Its text, with that of the OpenH264 it builds, is in THIRD-PARTY-NOTICES.md.',
  'tract-extra': () => 'Used under the Apache License 2.0, whose text ends THIRD-PARTY-NOTICES.md.',
};

function crates() {
  const cargo = (...args) =>
    execFileSync('cargo', [...args, '--manifest-path', path.join(root, 'engine/Cargo.toml'), '--locked'], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
  const [, targets] = /^\[graph\]\ntargets = \[([\s\S]*?)\]/m.exec(read('engine/deny.toml'));
  const shipped = new Set();
  for (const [, target] of targets.matchAll(/"([^"]+)"/g)) {
    const name = target.startsWith('wasm32') ? 'mrc_wasm' : 'mr-cast-engine';
    const tree = cargo('tree', '-p', name, '-e', 'normal', '--target', target, '--prefix', 'none', '-f', '{p}');
    for (const line of tree.split('\n').filter(Boolean)) {
      const [crate, version] = line.split(' ');
      shipped.add(`${crate}@${version.slice(1)}`);
    }
  }
  return JSON.parse(cargo('metadata', '--format-version', '1'))
    .packages.filter((p) => p.source && shipped.has(`${p.name}@${p.version}`))
    .map((p) => {
      const texts = licenceTexts(path.dirname(p.manifest_path));
      const fallback = WITHOUT_A_FILE[p.name];
      if (!texts.length && fallback) {
        const stated = `No licence file in the package. Its Cargo.toml says ${p.license}, by ${p.authors.join(', ')}.`;
        texts.push({ file: 'Cargo.toml', text: `${stated}\n\n${fallback(p.authors.join(', '))}` });
      }
      const source = `https://crates.io/crates/${p.name}/${p.version}`;
      return { kind: 'crate', name: p.name, version: p.version, licence: p.license, source, texts };
    });
}

function npmPackages() {
  const manifest = JSON.parse(read('package.json'));
  const wanted = shippedVersions(parseLock(read('pnpm-lock.yaml')), shippedRoots(manifest));
  const store = path.join(root, 'node_modules/.pnpm');
  const installed = new Map();
  for (const entry of readdirSync(store)) {
    const modules = path.join(store, entry, 'node_modules');
    if (!existsSync(modules)) continue;
    const names = readdirSync(modules).flatMap((n) =>
      n.startsWith('@') ? readdirSync(path.join(modules, n)).map((s) => `${n}/${s}`) : [n],
    );
    for (const name of names) {
      const file = path.join(modules, name, 'package.json');
      if (!existsSync(file)) continue;
      const found = JSON.parse(readFileSync(file, 'utf8'));
      installed.set(`${found.name}@${found.version}`, { ...found, folder: path.dirname(file) });
    }
  }
  return [...wanted].map((key) => {
    const found = installed.get(key);
    if (!found) throw new Error(`${key} ships and is not installed; run pnpm install`);
    const { name, version, license, folder } = found;
    const source = `https://www.npmjs.com/package/${name}/v/${version}`;
    return { kind: 'npm', name, version, licence: license, source, texts: licenceTexts(folder) };
  });
}

function fonts() {
  const folder = 'engine/assets/fonts';
  return readdirSync(path.join(root, folder))
    .filter((file) => file.endsWith('-OFL.txt'))
    .map((file) => ({
      kind: 'font',
      name: file.slice(0, -'-OFL.txt'.length),
      version: '',
      licence: 'OFL-1.1',
      source: '',
      texts: [{ file, text: read(`${folder}/${file}`) }],
    }));
}

const { allow, exceptions } = allowedLicences(read('engine/deny.toml'));
// The fonts are checked into the repository with their licence, so OFL is allowed for them alone.
const packages = [...crates(), ...npmPackages(), ...fonts()];
const text = notices(packages, { allow: [...allow, 'OFL-1.1'], exceptions });
writeFileSync(path.join(root, 'THIRD-PARTY-LICENSES.txt'), text);
console.log(`THIRD-PARTY-LICENSES.txt: ${packages.length} packages, ${Math.round(text.length / 1024)} KB`);
