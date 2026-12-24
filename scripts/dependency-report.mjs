// Writes what a change does to the dependencies, and exits 1 when something needs a person: a new install or build
// script, or lost provenance (docs/adr/0056-supply-chain-rules.md). Exits 2 when a registry could not be asked.
//   node scripts/dependency-report.mjs <base checkout> <head checkout> <report.md>

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  buildTimeCrates,
  dependencyChanges,
  hasChanges,
  packagesToLookUp,
  report,
  violations,
} from './lib/dependency-report.mjs';
import { commandData } from './lib/escape.mjs';
import { packageFacts } from './lib/registry-facts.mjs';

const [baseDir, headDir, out] = process.argv.slice(2);
if (!baseDir || !headDir || !out) {
  console.error('usage: node scripts/dependency-report.mjs <base checkout> <head checkout> <report.md>');
  process.exit(2);
}

const read = (dir) => ({
  manifest: readFileSync(path.join(dir, 'package.json'), 'utf8'),
  lock: readFileSync(path.join(dir, 'pnpm-lock.yaml'), 'utf8'),
  cargoLock: readFileSync(path.join(dir, 'engine/Cargo.lock'), 'utf8'),
});

function cargoMetadata(dir) {
  const manifest = path.join(dir, 'engine/Cargo.toml');
  const args = ['metadata', '--format-version', '1', '--locked', '--manifest-path', manifest];
  return JSON.parse(execFileSync('cargo', args, { encoding: 'utf8', maxBuffer: 1 << 28 }));
}

try {
  const groups = dependencyChanges(read(baseDir), read(headDir));
  const wanted = packagesToLookUp(groups);
  const builds = wanted.some((id) => id.startsWith('cargo:'))
    ? new Set([baseDir, headDir].flatMap((dir) => [...buildTimeCrates(cargoMetadata(dir))]))
    : new Set();
  const facts = await packageFacts(wanted, builds);
  const exceptions = path.join(headDir, '.github/dependency-exceptions.json');
  const accepted = existsSync(exceptions) ? JSON.parse(readFileSync(exceptions, 'utf8')) : {};
  const found = violations(groups, facts, accepted);
  writeFileSync(out, report(groups, facts, found));
  // Set only once the report is written, so the comment job runs only when there is one to post.
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${hasChanges(groups)}\n`);
  for (const { id, message } of found) {
    console.log(`::error title=A dependency needs a person::${commandData(`${id} ${message}`)}`);
  }
  process.exitCode = found.length ? 1 : 0;
} catch (error) {
  console.error(`::error title=The dependency report did not run::${commandData(error.message)}`);
  process.exitCode = 2;
}
