import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mr-cast-server-'));

test('a request the URL parser refuses is a 400, and the server keeps serving', async () => {
  const { startServer } = await import('../bin/lib/server.mjs');
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  const server = await startServer({ distDir: dir, dataDir: dir, port: 0 });
  try {
    const port = Number(new URL(server.url).port);
    // fetch rewrites the path, so send it as-is with node:http.
    const status = await new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: '//' }, (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode));
        })
        .on('error', reject);
    });
    assert.equal(status, 400);
    const after = await fetch(`${server.url}/data/settings.json`);
    assert.equal(after.status, 200);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a file that cannot be opened is a 404, and the server keeps serving', {
  skip: process.getuid?.() === 0 && 'root reads any file',
}, async () => {
  const { startServer } = await import('../bin/lib/server.mjs');
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  const locked = path.join(dir, 'locked.js');
  fs.writeFileSync(locked, 'x');
  fs.chmodSync(locked, 0o000);
  const server = await startServer({ distDir: dir, dataDir: dir, port: 0 });
  try {
    const res = await fetch(`${server.url}/locked.js`);
    assert.equal(res.status, 404);
    const after = await fetch(`${server.url}/data/settings.json`);
    assert.equal(after.status, 200);
  } finally {
    fs.chmodSync(locked, 0o644);
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a path with a trailing slash redirects to the same path without it, keeping the query', async () => {
  const { startServer } = await import('../bin/lib/server.mjs');
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  const server = await startServer({ distDir: dir, dataDir: dir, port: 0 });
  try {
    const res = await fetch(`${server.url}/plan/?x=1`, { redirect: 'manual' });
    assert.equal(res.status, 308);
    assert.equal(res.headers.get('location'), '/plan?x=1');
    assert.equal((await fetch(`${server.url}/`, { redirect: 'manual' })).status, 200);
    // A path that parses to //evil.example/ must not redirect to another site; fetch would rewrite it, so use node:http.
    const port = Number(new URL(server.url).port);
    const location = await new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: '/.//evil.example/' }, (res) => {
          res.resume();
          res.on('end', () => resolve(res.headers.location));
        })
        .on('error', reject);
    });
    assert.equal(location, '/evil.example');
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a run's missing optional data file is a 204, and an unknown one stays a 404", async () => {
  const { startServer } = await import('../bin/lib/server.mjs');
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  const server = await startServer({ distDir: dir, dataDir: dir, port: 0 });
  try {
    for (const file of ['plan.json', 'images.json', 'voiceover.json']) {
      const res = await fetch(`${server.url}/data/${file}`);
      assert.equal(res.status, 204, file);
      assert.equal(await res.text(), '');
    }
    assert.equal((await fetch(`${server.url}/data/secret.txt`)).status, 404);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a data change the caller rejects reaches the page as a problems event, before the reload', async () => {
  const { startServer } = await import('../bin/lib/server.mjs');
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  const server = await startServer({
    distDir: dir,
    dataDir: dir,
    port: 0,
    onDataChange: async () => ({ problems: ['✗ scenes[0].hunkId: no hunk h99'] }),
  });
  const ac = new AbortController();
  try {
    const res = await fetch(`${server.url}/events`, { signal: ac.signal });
    const reader = res.body.getReader();
    let seen = '';
    const until = async (text) => {
      while (!seen.includes(text)) {
        const { value, done } = await reader.read();
        if (done) break;
        seen += new TextDecoder().decode(value);
      }
    };
    await until(': connected');
    fs.writeFileSync(path.join(dir, 'storyboard.json'), '{}');
    await until('event: change');
    const problems = seen.indexOf('event: problems');
    assert.ok(problems >= 0 && problems < seen.indexOf('event: change'), seen);
    assert.match(seen, /data: \["✗ scenes\[0\]\.hunkId: no hunk h99"\]/);
  } finally {
    ac.abort();
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
