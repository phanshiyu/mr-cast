// Writes npm-shrinkwrap.json for the package being packed. prepack runs it, and CI's package job, which packs with
// --ignore-scripts, runs it itself. The file is generated, never committed (docs/adr/0056-supply-chain-rules.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { shrinkwrap } from './lib/shrinkwrap.mjs';

const root = new URL('..', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const out = shrinkwrap(JSON.parse(read('package.json')), read('pnpm-lock.yaml'));
writeFileSync(new URL('npm-shrinkwrap.json', root), `${JSON.stringify(out, null, 2)}\n`);
console.log(`npm-shrinkwrap.json: ${Object.keys(out.packages).length - 1} packages`);
