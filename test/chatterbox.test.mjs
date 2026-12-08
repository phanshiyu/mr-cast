// The Chatterbox voice option (docs/adr/0055): choosing it, its pins, taking onnxruntime out of its archive, resuming a
// download, and keeping its clips findable at any pace. Nothing here downloads the model.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PINS, extractLibrary, runtimePin } from '../bin/lib/chatterbox.mjs';
import { downloadChecked } from '../bin/lib/download.mjs';
import { UserError } from '../bin/lib/errors.mjs';
import { settingsFrom } from '../bin/lib/settings.mjs';
import { readVoiceover, speedFor } from '../bin/lib/voice.mjs';
import { formatVoices, resolveVoice } from '../bin/lib/voices.mjs';
import { clipFor, narrationKey } from '../shared/voice.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mr-cast-chatterbox-'));
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

test('chatterbox:demo is a voice, by its full name or its bare one, and tiny-voca stays the default', () => {
  assert.equal(resolveVoice({ voice: 'chatterbox:demo' }), 'chatterbox:demo');
  assert.equal(resolveVoice({ voice: 'demo' }), 'chatterbox:demo');
  assert.equal(resolveVoice({ engine: 'chatterbox' }), 'chatterbox:demo');
  assert.equal(resolveVoice({}), 'tiny-voca:m2');
  assert.throws(
    () => resolveVoice({ voice: 'chatterbox:m2' }),
    /unknown voice "chatterbox:m2" for chatterbox; chatterbox has demo/,
  );
  const listed = formatVoices();
  assert.ok(
    listed.some((line) => /^ {2}chatterbox:demo {2}\S/.test(line)),
    listed.join('\n'),
  );
  assert.ok(
    listed.some((line) => /^ {2}tiny-voca:m2 {5}\S/.test(line)),
    'the names line up',
  );
});

test('chatterbox speaks at its own speed: --speed is refused, and --pace keeps only its pauses', () => {
  assert.throws(() => settingsFrom({ voice: 'chatterbox:demo', speed: '1.2' }), /chatterbox speaks at its own speed/);
  const slower = settingsFrom({ voice: 'chatterbox:demo', pace: 'slower' });
  const tiny = settingsFrom({ pace: 'slower' });
  assert.equal(slower.pace.speed, 1);
  assert.equal(slower.pace.pauses, tiny.pace.pauses);
  assert.notEqual(tiny.pace.speed, 1);
  assert.equal(speedFor('chatterbox:demo', 0.85), 1);
  assert.equal(speedFor('tiny-voca:m2', 0.85), 0.85);
});

test('a chatterbox clip is found under any pace, and a clip of another take is voiced again', () => {
  const dir = tmp();
  const text = 'One sentence.';
  const key = narrationKey(text, 'chatterbox:demo', 1);
  const clip = { src: `audio/${key}.wav`, seconds: 2, voice: 'chatterbox:demo', speed: 1 };
  const write = (take) =>
    fs.writeFileSync(
      path.join(dir, 'voiceover.json'),
      JSON.stringify({ voice: 'chatterbox:demo', speed: 1, pauses: 1.3, clips: { [key]: { ...clip, take } } }),
    );
  write(100 + PINS.take);
  const voiceover = readVoiceover(dir);
  assert.ok(clipFor(voiceover, text), 'kept at its own take');
  write(2);
  assert.equal(clipFor(readVoiceover(dir), text), undefined, "tiny-voca's take is not chatterbox's");
});

test('every platform the package ships has its onnxruntime pinned, and any other is a user error', () => {
  for (const key of ['darwin-arm64', 'darwin-x64', 'linux-x64', 'linux-arm64', 'win32-x64']) {
    const pin = runtimePin(key);
    for (const field of ['archive', 'member', 'library'])
      assert.ok(typeof pin[field] === 'string' && pin[field], `${key}.${field}`);
    assert.match(pin.archiveSha256, /^[0-9a-f]{64}$/);
    assert.match(pin.librarySha256, /^[0-9a-f]{64}$/);
    assert.ok(pin.member.endsWith(`/${pin.library}`), `${key} takes the library it names`);
  }
  assert.throws(
    () => runtimePin('sunos-x64'),
    (err) => err instanceof UserError && /no onnxruntime for sunos-x64/.test(err.message),
  );
});

test('the shipped voice matches its pin, and its arrays fill the file exactly', () => {
  const file = path.join(import.meta.dirname, '..', PINS.voice.file);
  const data = fs.readFileSync(file);
  assert.equal(data.length, PINS.voice.bytes);
  assert.equal(sha256(data), PINS.voice.sha256);
  const width = { f32: 4, i64: 8 };
  const bytes = PINS.voice.arrays.reduce((n, a) => n + a.shape.reduce((m, d) => m * d, 1) * width[a.dtype], 0);
  assert.equal(bytes, data.length);
  const files = PINS.model.files.map((f) => f.name);
  for (const name of [PINS.model.embedTokens, PINS.model.languageModel, PINS.model.decoder, PINS.model.tokenizer])
    assert.ok(files.includes(name), `${name} is pinned`);
  assert.match(PINS.model.revision, /^[0-9a-f]{40}$/);
});

/** A tgz holding `members` ({ name: content }, or { name: { link } } for a symlink) under one folder. */
function archive(dir, members) {
  const src = path.join(dir, 'src');
  for (const [name, content] of Object.entries(members)) {
    const at = path.join(src, name);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (typeof content === 'string') fs.writeFileSync(at, content);
    else fs.symlinkSync(content.link, at);
  }
  const out = path.join(dir, 'rt.tgz');
  assert.equal(spawnSync('tar', ['-czf', out, '-C', src, 'rt'], { stdio: 'ignore' }).status, 0);
  return out;
}

test('onnxruntime is taken out of its archive only when the one pinned file matches its hash', async () => {
  const dir = tmp();
  const tgz = archive(dir, { 'rt/lib/libonnxruntime.so.9': 'the library', 'rt/lib/other': 'not this' });
  const pin = {
    member: 'rt/lib/libonnxruntime.so.9',
    library: 'libonnxruntime.so.9',
    librarySha256: sha256('the library'),
  };
  const out = path.join(dir, 'out');
  fs.mkdirSync(out);
  await extractLibrary(out, tgz, pin);
  assert.deepEqual(fs.readdirSync(out), ['libonnxruntime.so.9']);
  assert.equal(fs.readFileSync(path.join(out, 'libonnxruntime.so.9'), 'utf8'), 'the library');

  const bad = path.join(dir, 'bad');
  fs.mkdirSync(bad);
  await assert.rejects(
    extractLibrary(bad, tgz, { ...pin, librarySha256: sha256('another') }),
    /failed its integrity check/,
  );
  assert.deepEqual(fs.readdirSync(bad), [], 'nothing is kept, and the work folder is gone');
});

test('a symlink where the library should be is refused', async () => {
  const dir = tmp();
  const tgz = archive(dir, { 'rt/lib/real': 'x', 'rt/lib/libonnxruntime.so': { link: 'real' } });
  const out = path.join(dir, 'out');
  fs.mkdirSync(out);
  await assert.rejects(
    extractLibrary(out, tgz, {
      member: 'rt/lib/libonnxruntime.so',
      library: 'libonnxruntime.so',
      librarySha256: sha256('x'),
    }),
    /is not a regular file/,
  );
  assert.deepEqual(fs.readdirSync(out), []);
});

/** A server for `body` that honours Range requests unless `ranges` is false, and stops after `cut` bytes once. */
async function rangeServer(body, { ranges = true, cut } = {}) {
  const seen = [];
  let cutOnce = cut;
  const server = http.createServer((req, res) => {
    seen.push(req.headers.range ?? null);
    const from = ranges && req.headers.range ? Number(/bytes=(\d+)-/.exec(req.headers.range)[1]) : 0;
    const rest = body.subarray(from);
    res.writeHead(from ? 206 : 200, { 'content-length': rest.length, connection: 'close' });
    if (cutOnce !== undefined) {
      // A connection that drops after some of the bytes, as a real download can.
      res.write(rest.subarray(0, cutOnce), () => setTimeout(() => res.socket.destroy(), 20));
      cutOnce = undefined;
      return;
    }
    res.end(rest);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/f`, seen, close: () => server.close() };
}

test('a download that stops is resumed where it stopped, and the whole file is still checked', async () => {
  const dir = tmp();
  const body = Buffer.from('0123456789abcdefghij');
  const file = { name: 'model.bin', bytes: body.length, sha256: sha256(body) };
  const server = await rangeServer(body, { cut: 7 });
  await assert.rejects(downloadChecked(server.url, dir, file));
  assert.equal(fs.readFileSync(path.join(dir, 'model.bin.part'), 'utf8'), '0123456', 'what arrived is kept');
  await downloadChecked(server.url, dir, file);
  server.close();
  assert.deepEqual(server.seen, [null, 'bytes=7-']);
  assert.deepEqual(fs.readdirSync(dir), ['model.bin']);
  assert.equal(fs.readFileSync(path.join(dir, 'model.bin'), 'utf8'), body.toString());
});

test('a server that ignores the range sends the whole file again, which starts the part over', async () => {
  const dir = tmp();
  const body = Buffer.from('0123456789');
  const file = { name: 'model.bin', bytes: body.length, sha256: sha256(body) };
  fs.writeFileSync(path.join(dir, 'model.bin.part'), '01234');
  const server = await rangeServer(body, { ranges: false });
  await downloadChecked(server.url, dir, file);
  server.close();
  assert.equal(fs.readFileSync(path.join(dir, 'model.bin'), 'utf8'), '0123456789');
});

test('a part that does not hash right is thrown away', async () => {
  const dir = tmp();
  const body = Buffer.from('0123456789');
  const file = { name: 'model.bin', bytes: body.length, sha256: sha256(body) };
  fs.writeFileSync(path.join(dir, 'model.bin.part'), 'XXXXX');
  const server = await rangeServer(body);
  await assert.rejects(downloadChecked(server.url, dir, file), /failed its integrity check/);
  assert.deepEqual(fs.readdirSync(dir), []);
  await downloadChecked(server.url, dir, file);
  server.close();
  assert.equal(fs.readFileSync(path.join(dir, 'model.bin'), 'utf8'), '0123456789');
});
