// Downloads of pinned files: the voice models and onnxruntime (docs/adr/0046, 0055). A file is kept under its name only
// when its sha256 matches the pin; until then it is `<name>.part`, which the next download resumes with a Range request.
// Callers hold the engine's cache lock, so one process writes a `.part` at a time.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './errors.mjs';

/** A download that sends nothing for this long is given up, however large it is. */
const IDLE_MS = 120_000;
const WRITE_ERRORS = new Set(['ENOSPC', 'EDQUOT', 'EACCES', 'EPERM', 'EROFS']);

/** The Hub, or the mirror HF_ENDPOINT names, as huggingface_hub reads it. */
export const hubUrl = () => (process.env.HF_ENDPOINT || 'https://huggingface.co').replace(/\/+$/, '');

/** The sha256 of what `file` holds so far, fed into `hash`. */
async function hashSoFar(file, hash) {
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
}

/**
 * Downloads `file` ({ name, bytes, sha256 }) from `url` into `dir`, keeping it only when its sha256 matches. What
 * arrives goes to `<name>.part`; a download that stops keeps it, and the next one asks for the rest. A part that fails
 * the check, or a server that sends the whole file again, starts over.
 */
export async function downloadChecked(url, dir, file, { fetchImpl = fetch, idleMs = IDLE_MS } = {}) {
  const dest = path.join(dir, file.name);
  const part = `${dest}.part`;
  const ctl = new AbortController();
  let timer;
  const stillSending = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctl.abort(new Error(`${url} sent nothing for ${idleMs / 1000} s`)), idleMs);
  };
  const cannotWrite = (err) => {
    throw WRITE_ERRORS.has(err.code)
      ? new UserError(`could not write ${file.name} into ${dir} (${err.code}: ${err.message})`)
      : err;
  };
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let have = fs.statSync(part, { throwIfNoEntry: false })?.size ?? 0;
  if (have > file.bytes) {
    fs.rmSync(part, { force: true });
    have = 0;
  }
  let hash = crypto.createHash('sha256');
  if (have) await hashSoFar(part, hash);
  let out = null;
  try {
    if (have < file.bytes) {
      stillSending();
      const res = await fetchImpl(url, { signal: ctl.signal, headers: have ? { range: `bytes=${have}-` } : {} });
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      if (have && res.status !== 206) {
        // The server sent the whole file, not the rest: start the part over.
        have = 0;
        hash = crypto.createHash('sha256');
      }
      out = await fs.promises.open(part, have ? 'a' : 'w').catch(cannotWrite);
      for await (const chunk of res.body) {
        stillSending();
        hash.update(chunk);
        await out.write(chunk).catch(cannotWrite);
      }
      await out.close().catch(cannotWrite);
      out = null;
    }
    const sha256 = hash.digest('hex');
    if (sha256 !== file.sha256) {
      fs.rmSync(part, { force: true });
      throw new Error(`${file.name} failed its integrity check (sha256 ${sha256}, expected ${file.sha256})`);
    }
    fs.renameSync(part, dest);
  } finally {
    clearTimeout(timer);
    await out?.close().catch(() => {});
    if ((fs.statSync(part, { throwIfNoEntry: false })?.size ?? 1) === 0) fs.rmSync(part, { force: true });
  }
}

/** Whether every one of `files` is under `dir` at its pinned size. */
export const allThere = (dir, files) =>
  files.every((f) => fs.statSync(path.join(dir, f.name), { throwIfNoEntry: false })?.size === f.bytes);
