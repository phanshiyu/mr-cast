// Chatterbox Turbo, the second voice (docs/adr/0055-chatterbox-turbo-voice-option.md). Node downloads, checks and locks;
// the engine checks again and speaks. Every pin is in shared/chatterbox.json, which the engine embeds too: the model's
// files at their revision, this platform's onnxruntime archive and the one library taken from it, and the voice, which
// ships in the package as its conditioning (assets/chatterbox/demo.bin).

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { allThere, downloadChecked, hubUrl } from './download.mjs';
import { UserError } from './errors.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared', 'chatterbox.json'), 'utf8'));

/** This machine's name in the pins, as the package names engine/bin/<platform>-<arch>. */
const platformKey = (platform = process.platform, arch = process.arch) => `${platform}-${arch}`;

/** This platform's onnxruntime pin, or a UserError naming the platforms there are. */
export function runtimePin(key = platformKey()) {
  const pin = PINS.onnxruntime.platforms[key];
  if (!pin)
    throw new UserError(
      `chatterbox has no onnxruntime for ${key}; it runs on ${Object.keys(PINS.onnxruntime.platforms).join(', ')}`,
    );
  return pin;
}

const modelBytes = PINS.model.files.reduce((n, f) => n + f.bytes, 0);
/** What a first use downloads on this platform, in MB: the model and onnxruntime's archive (tiny-voca is its own). */
export const CHATTERBOX_MB = Math.round(
  (modelBytes + (PINS.onnxruntime.platforms[platformKey()]?.archiveBytes ?? 0)) / 1e6,
);

/** The model's directory under the engine's cache, for the pinned revision. */
const chatterboxModelDir = (cacheRoot) => path.join(cacheRoot, PINS.model.revision.slice(0, 8));
/** onnxruntime's directory, apart from the model's, so a new model revision does not download it again. */
const chatterboxRuntimeDir = (cacheRoot) => path.join(cacheRoot, `onnxruntime-${PINS.onnxruntime.version}`);
/** The voice, which ships in the package. */
const chatterboxVoiceFile = () => path.join(ROOT, PINS.voice.file);

const libraryFile = (pin) => ({ name: pin.library, bytes: pin.libraryBytes, sha256: pin.librarySha256 });

export const chatterboxDownloaded = (cacheRoot) => {
  const pin = PINS.onnxruntime.platforms[platformKey()];
  return (
    Boolean(pin) &&
    allThere(chatterboxModelDir(cacheRoot), PINS.model.files) &&
    allThere(chatterboxRuntimeDir(cacheRoot), [libraryFile(pin)])
  );
};

/**
 * Takes the pinned library out of the onnxruntime archive in `dir` into `dir`, through a fresh directory, with the
 * system's tar (which reads zip on Windows 10 and later). Only the one pinned member is extracted, and the result is
 * kept only when its sha256 matches.
 */
export async function extractLibrary(dir, archive, pin) {
  const work = fs.mkdtempSync(path.join(dir, '.extract-'));
  try {
    execFileSync('tar', ['-xf', archive, '-C', work, pin.member], { stdio: ['ignore', 'ignore', 'pipe'] });
    const extracted = path.join(work, pin.member);
    if (!fs.lstatSync(extracted).isFile())
      throw new Error(`${pin.member} in ${path.basename(archive)} is not a regular file`);
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(extracted)) hash.update(chunk);
    const sha256 = hash.digest('hex');
    if (sha256 !== pin.librarySha256)
      throw new Error(`${pin.library} failed its integrity check (sha256 ${sha256}, expected ${pin.librarySha256})`);
    fs.renameSync(extracted, path.join(dir, pin.library));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Downloads what is missing of the model and onnxruntime into `cacheRoot`. The caller holds the engine's lock. */
export async function downloadChatterbox(cacheRoot) {
  const pin = runtimePin();
  const modelDir = chatterboxModelDir(cacheRoot);
  fs.mkdirSync(modelDir, { recursive: true });
  for (const file of PINS.model.files) {
    if (allThere(modelDir, [file])) continue;
    await downloadChecked(`${hubUrl()}/${PINS.model.repo}/resolve/${PINS.model.revision}/${file.name}`, modelDir, file);
  }
  const runtimeDir = chatterboxRuntimeDir(cacheRoot);
  if (allThere(runtimeDir, [libraryFile(pin)])) return;
  fs.mkdirSync(runtimeDir, { recursive: true });
  const archive = { name: pin.archive, bytes: pin.archiveBytes, sha256: pin.archiveSha256 };
  const base = (process.env.MR_CAST_ONNXRUNTIME_URL || PINS.onnxruntime.url).replace(/\/*$/, '/');
  await downloadChecked(`${base}${pin.archive}`, runtimeDir, archive);
  try {
    await extractLibrary(runtimeDir, path.join(runtimeDir, pin.archive), pin);
  } finally {
    fs.rmSync(path.join(runtimeDir, pin.archive), { force: true });
  }
}

/** The files a chatterbox job names for the engine. */
export const chatterboxJob = (cacheRoot) => ({
  speaker: 'chatterbox',
  chatterbox: {
    model: chatterboxModelDir(cacheRoot),
    runtime: chatterboxRuntimeDir(cacheRoot),
    voice: chatterboxVoiceFile(),
  },
});

/** Where the model comes from, for an error message. */
export const chatterboxSource = () =>
  `${hubUrl().replace(/^https?:\/\//, '')}/${PINS.model.repo} and ${new URL(PINS.onnxruntime.url).host}`;
