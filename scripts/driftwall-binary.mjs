// Puts driftwall's binary where its launcher looks, from the release archive whose sha256 is below. The package's own
// postinstall downloads it with no checksum, so pnpm-workspace.yaml does not run it, and `pnpm arch` and the agent
// hooks run this first (docs/adr/0056-supply-chain-rules.md). To move to a newer driftwall, take the sums from the
// asset digests on the release page.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '0.8.1';
const ARCHIVES = {
  'darwin-arm64': ['aarch64-apple-darwin', 'dccaa3c43ea46209fb568087126b0a2a6cd9b924a3f1a2c3112e3546c5f39e02'],
  'darwin-x64': ['x86_64-apple-darwin', '425ec37c05153eaea743b1b657f04dae6d6f2adef9e15ef575efe7310be7b1d6'],
  'linux-arm64': ['aarch64-unknown-linux-gnu', 'c9d15f0ab5a4d718c72d8d4ea4daea9ecd715c4592a4f0735eae49369eae41a9'],
  'linux-x64': ['x86_64-unknown-linux-gnu', '8cc1fc42e51a13befd6292b363a98929b800a53012c2591a518cd13f0bd6ffd3'],
};

function fail(message) {
  console.error(`driftwall-binary: ${message}`);
  process.exit(1);
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (file) => (existsSync(file) ? readFileSync(file) : undefined);

// A folder, not an import: the script ships with nothing and only writes into the installed package.
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const home = realpathSync(path.join(root, 'node_modules', 'driftwall'));
const { version } = JSON.parse(readFileSync(path.join(home, 'package.json'), 'utf8'));
if (version !== VERSION) fail(`driftwall ${version} is installed, but the sums here are for ${VERSION}`);
const platform = `${process.platform}-${process.arch}`;
const [triple, expected] = ARCHIVES[platform] ?? fail(`no sum for ${platform}`);

const folder = path.join(home, 'node_modules', '.bin_real');
const binary = path.join(folder, 'driftwall');
// Written after a checked download: the archive's sum, then the binary's, so a binary from anywhere else is replaced.
const stamp = path.join(folder, 'checked');
const kept = read(binary);
if (kept && read(stamp)?.toString() === `${expected} ${sha256(kept)}`) process.exit(0);

const name = `driftwall-${triple}`;
const url = `https://github.com/phanshiyu/driftwall/releases/download/v${VERSION}/${name}.tar.xz`;
const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
if (!response.ok) fail(`${url} answered ${response.status}`);
const archive = Buffer.from(await response.arrayBuffer());
if (sha256(archive) !== expected) fail(`${url} has sha256 ${sha256(archive)}, not ${expected}`);

mkdirSync(folder, { recursive: true });
const unpacked = mkdtempSync(path.join(folder, 'unpack-'));
try {
  // tar reads the bytes that were just checked, so no copy of the download sits on disk for anything to change.
  execFileSync('tar', ['-xJf', '-'], { cwd: unpacked, input: archive });
  renameSync(path.join(unpacked, name, 'driftwall'), binary);
  chmodSync(binary, 0o755);
  writeFileSync(stamp, `${expected} ${sha256(readFileSync(binary))}`);
} finally {
  rmSync(unpacked, { recursive: true, force: true });
}
