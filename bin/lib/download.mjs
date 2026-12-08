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
  // One handle on the part for its size, what it holds and what is added, so nothing can swap the file in between.
  const out = await fs.promises.open(part, 'a+').catch(cannotWrite);
  let kept = 0;
  let keep = false;
  try {
    let have = (await out.stat()).size;
    if (have > file.bytes) {
      await out.truncate(0);
      have = 0;
    }
    let hash = crypto.createHash('sha256');
    const buffer = Buffer.alloc(1 << 20);
    for (let at = 0; at < have; ) {
      const { bytesRead } = await out.read(buffer, 0, Math.min(buffer.length, have - at), at);
      if (!bytesRead) break;
      hash.update(buffer.subarray(0, bytesRead));
      at += bytesRead;
    }
    kept = have;
    if (have < file.bytes) {
      stillSending();
      const res = await fetchImpl(url, { signal: ctl.signal, headers: have ? { range: `bytes=${have}-` } : {} });
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      if (have && res.status !== 206) {
        // The server sent the whole file, not the rest: start the part over.
        await out.truncate(0);
        kept = 0;
        hash = crypto.createHash('sha256');
      }
      // Opened to append, so every write goes to the end of the part.
      for await (const chunk of res.body) {
        stillSending();
        hash.update(chunk);
        await out.write(chunk).catch(cannotWrite);
        kept += chunk.length;
      }
    }
    const sha256 = hash.digest('hex');
    if (sha256 !== file.sha256) {
      kept = 0;
      throw new Error(`${file.name} failed its integrity check (sha256 ${sha256}, expected ${file.sha256})`);
    }
    keep = true;
  } finally {
    clearTimeout(timer);
    await out.close().catch(() => {});
    // A part with nothing worth resuming goes; one that failed its check is nothing worth resuming.
    if (!keep && kept === 0) fs.rmSync(part, { force: true });
  }
  fs.renameSync(part, dest);
}

/** Whether every one of `files` is under `dir` at its pinned size. */
export const allThere = (dir, files) =>
  files.every((f) => fs.statSync(path.join(dir, f.name), { throwIfNoEntry: false })?.size === f.bytes);
