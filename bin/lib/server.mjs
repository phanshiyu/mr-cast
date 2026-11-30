import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { BUILT_FILE, PLAN_FILE, writeChoice } from './plan.mjs';
import { AUDIO_NAME } from './voice.mjs';
import { IMAGE_NAME, IMAGES_DIR, IMAGES_FILE } from './images.mjs';

const HOST = '127.0.0.1';
const PORT_ATTEMPTS = 21;
const DEBOUNCE_MS = 150;
const KEEPALIVE_MS = 25_000;
const IDLE_TICK_MS = 1_000;
const DATA_FILES = new Set(['hunks.json', 'storyboard.json', 'meta.json', IMAGES_FILE, PLAN_FILE, BUILT_FILE]);
// A choice is a topic id and two words; anything near this size is not one.
const BODY_MAX = 4096;
export const TOKEN_HEADER = 'x-mr-cast-token';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

/**
 * Streams `file`, honouring a single-range Range header so media elements can seek.
 * It opens the file first, so a clip deleted meanwhile still streams or answers 404, and a
 * read that fails cannot take the server down.
 */
function sendFile(req, res, file, headers = {}, missing = (r) => send(r, 404, 'not found')) {
  fs.open(file, 'r', (openErr, fd) => {
    if (openErr) return openErr.code === 'ENOENT' ? missing(res) : send(res, 404, 'not found');
    fs.fstat(fd, (err, st) => {
      // The client went away, or the server closed, while the file opened: piping to the dead response would throw.
      if (res.destroyed) return fs.close(fd, () => {});
      if (err || !st.isFile()) {
        fs.close(fd, () => {});
        return send(res, 404, 'not found');
      }
      const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
      const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
      if (!range || (!range[1] && !range[2])) {
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', ...headers });
        return streamFd(res, fd);
      }
      const start = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (start > end) {
        fs.close(fd, () => {});
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${st.size}`,
        'Accept-Ranges': 'bytes',
        ...headers,
      });
      streamFd(res, fd, { start, end });
    });
  });
}

/** Pipes an open file to the response; the stream closes the file itself. */
function streamFd(res, fd, range = {}) {
  pipeline(fs.createReadStream(null, { fd, ...range }), res, (err) => {
    // The client went away, or the read failed after the headers went out; nothing more can be sent.
    if (err && !res.destroyed) res.destroy();
  });
}

function noContent(res) {
  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(body);
}

/** Resolve a URL path inside `root`, or null if it would escape it. */
function safeJoin(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const file = path.resolve(root, `.${path.posix.normalize(`/${decoded}`)}`);
  return file === root || file.startsWith(root + path.sep) ? file : null;
}

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

/**
 * POST /plan/choice from the plan page. A page on another site can send this request too, so it must carry the
 * token from the URL mr-cast opened, which other sites cannot read. A JSON content type makes a browser ask
 * first for a cross-site request, which this server never allows.
 */
function postChoice(req, res, { token, dataDir, preread }) {
  const given = Buffer.from(String(req.headers[TOKEN_HEADER] ?? ''));
  if (given.length !== token.length || !timingSafeEqual(given, token))
    return sendJson(res, 403, { error: 'missing or wrong token; open the URL mr-cast printed' });
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? ''))
    return sendJson(res, 415, { error: 'send application/json' });
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > BODY_MAX) {
      sendJson(res, 413, { error: 'request too large' });
      req.destroy();
    } else chunks.push(chunk);
  });
  req.on('end', () => {
    if (size > BODY_MAX) return;
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return sendJson(res, 400, { error: 'body is not JSON' });
    }
    let result;
    try {
      result = writeChoice(dataDir, body, { preread });
    } catch (err) {
      result = { status: 500, error: `could not write plan.json: ${err.message}` };
    }
    sendJson(res, result.status, result.error ? { error: result.error } : { ok: true });
  });
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, HOST);
  });
}

/**
 * Serve the player from `distDir` and live data from `dataDir`.
 * `onDataChange(fileName)` runs (debounced, one batch at a time, awaited) before clients are told to reload; it may
 * return `{ problems }`, the lines that keep the page on its last good storyboard ([] once it is good again). When
 * `holding()` is true once the batch is done, clients are told only that an update is coming, and the caller reloads
 * them later with `reload()`.
 * `getVoiceover()` is the voiceover the player should use, or null for silent scenes. `getStoryboard()`, when given,
 * is the storyboard served in place of the file on disk, so the caller can keep it paired with its voiceover.
 * `audience` is the command's
 * --audience, served as settings.json so the plan page can word its depths for a pre-read.
 * The plan page changes plan.json through POST /plan/choice, with the returned `token` in TOKEN_HEADER.
 * Each open page holds one /events stream, so their number is the pages open: `onViewers(count)` hears each change.
 * With `idle.ms`, `idle.onIdle()` runs once no page has been open, and `idle.busy?.()` has been false, for that long:
 * the count starts from the start, from the last page leaving, or from the end of the work `busy` reports, such as
 * a voicing. `idle.onDeadline?.(ms)` hears when it would run, as a timestamp, or null while it is not counting.
 */
export async function startServer({
  distDir,
  dataDir,
  port,
  onDataChange,
  holding,
  getVoiceover,
  getStoryboard,
  audience = 'familiar',
  onViewers,
  idle,
}) {
  const root = path.resolve(distDir);
  const token = randomBytes(16).toString('hex');
  const tokenBytes = Buffer.from(token);
  const clients = new Set();
  let allowedHosts = new Set();
  let idleTicker = null;
  let deadline = null;
  let closing = false;
  const countDown = () => {
    if (!idle?.ms || closing) return;
    const next = clients.size || idle.busy?.() ? null : (deadline ?? Date.now() + idle.ms);
    if (next !== deadline) idle.onDeadline?.(next);
    deadline = next;
    if (deadline !== null && Date.now() >= deadline) {
      clearInterval(idleTicker);
      idle.onIdle();
    }
  };
  const viewersChanged = () => {
    onViewers?.(clients.size);
    countDown();
  };

  const handle = (req, res) => {
    // Binding to 127.0.0.1 does not stop DNS rebinding: a page on evil.example can resolve
    // its own name to 127.0.0.1 and read responses, but its requests carry the wrong Host.
    if (!allowedHosts.has(req.headers.host?.toLowerCase())) return send(res, 403, 'forbidden host');
    let pathname;
    let search;
    try {
      ({ pathname, search } = new URL(req.url, `http://${HOST}`));
    } catch {
      return send(res, 400, 'bad request');
    }
    // The page loads its assets and data relative to its own path, so /plan/ would look for them under /plan/.
    if (pathname.length > 1 && pathname.endsWith('/')) {
      // Leading slashes collapse to one, so the target can never read as another site (//evil.example).
      res.writeHead(308, { Location: `/${pathname.replace(/^\/+|\/+$/g, '')}${search}` });
      return res.end();
    }
    if (pathname === '/plan/choice') {
      if (req.method !== 'POST') return send(res, 405, 'method not allowed');
      return postChoice(req, res, { token: tokenBytes, dataDir, preread: audience === 'preread' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');

    if (pathname === '/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      clients.add(res);
      viewersChanged();
      req.on('close', () => {
        clients.delete(res);
        if (!closing) viewersChanged();
      });
      return;
    }

    if (pathname === '/data/settings.json') return sendJson(res, 200, { audience });

    if (pathname === '/data/voiceover.json') {
      const voiceover = getVoiceover?.();
      if (!voiceover) return noContent(res);
      res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
      return res.end(JSON.stringify(voiceover));
    }

    if (pathname === '/data/storyboard.json' && getStoryboard) return sendJson(res, 200, getStoryboard());

    const audio = pathname.match(/^\/data\/audio\/([^/]+)$/);
    if (audio) {
      if (!AUDIO_NAME.test(audio[1])) return send(res, 404, 'not found');
      // Clip names are content hashes, so a cached clip never goes stale.
      return sendFile(req, res, path.join(dataDir, 'audio', audio[1]), {
        'Cache-Control': 'max-age=31536000, immutable',
      });
    }

    // Only the run's copies of its pictures, by their hashed names; nothing else of the run directory is served.
    const image = pathname.match(/^\/data\/images\/([^/]+)$/);
    if (image) {
      if (!IMAGE_NAME.test(image[1])) return send(res, 404, 'not found');
      return sendFile(req, res, path.join(dataDir, IMAGES_DIR, image[1]), {
        'Cache-Control': 'max-age=31536000, immutable',
      });
    }

    const data = pathname.match(/^\/data\/([^/]+)$/);
    if (data) {
      if (!DATA_FILES.has(data[1])) return send(res, 404, 'not found');
      // A run without one of its optional files gets 204, which the page reads as absent without a console error.
      return sendFile(req, res, path.join(dataDir, data[1]), { 'Cache-Control': 'no-store' }, noContent);
    }

    const file = safeJoin(root, pathname);
    if (!file) return send(res, 403, 'forbidden');
    fs.stat(file, (err, st) => {
      if (!err && st.isFile()) return sendFile(req, res, file);
      // Client-side routes have no extension; missing assets should 404, not return HTML.
      if (path.extname(pathname)) return send(res, 404, 'not found');
      sendFile(req, res, path.join(root, 'index.html'), { 'Cache-Control': 'no-store' });
    });
  };
  const server = http.createServer((req, res) => {
    try {
      handle(req, res);
    } catch (err) {
      // The request path is left out: it is the client's, and could forge a log line.
      console.error(`mr-cast: a request failed · ${err.message}`);
      if (!res.headersSent) send(res, 500, 'internal error');
      else res.destroy();
    }
  });

  let bound;
  for (let p = port; p < port + PORT_ATTEMPTS && !bound; p++) {
    try {
      bound = await listen(server, p);
    } catch (err) {
      if (err.code !== 'EADDRINUSE') throw err;
    }
  }
  if (!bound) throw new Error(`ports ${port}-${port + PORT_ATTEMPTS - 1} are all in use; pass --port`);
  allowedHosts = new Set([`${HOST}:${bound}`, `localhost:${bound}`]);
  // Checked often, since `busy` can change at any time; a quarter of the limit keeps a short limit in the tests close.
  if (idle?.ms) idleTicker = setInterval(countDown, Math.max(10, Math.min(IDLE_TICK_MS, idle.ms / 4)));
  countDown();

  const broadcast = (msg) => {
    for (const c of clients) c.write(msg);
  };
  const keepalive = setInterval(() => broadcast(': keepalive\n\n'), KEEPALIVE_MS);

  const pending = new Set();
  let timer = null;
  let handling = Promise.resolve();
  const watcher = fs.watch(dataDir, (_event, name) => {
    // Some platforms omit the file name; treat that as "something changed".
    const file = name ? String(name) : 'storyboard.json';
    if (!DATA_FILES.has(file)) return;
    pending.add(file);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const changed = [...pending];
      pending.clear();
      handling = handling.then(async () => {
        // The last word on the storyboard in this batch: the problems that keep the page on its last good version
        // (an empty list once it is good again), sent to the page as a `problems` event.
        let problems = null;
        for (const f of changed) {
          try {
            const result = await onDataChange?.(f);
            if (Array.isArray(result?.problems)) problems = result.problems;
          } catch (err) {
            console.error(`mr-cast: ${f} changed · ${err.message}`);
          }
        }
        if (problems) broadcast(`event: problems\ndata: ${JSON.stringify(problems.map(String))}\n\n`);
        // Asked only now: a voicing can finish, or be superseded, while the batch is handled.
        broadcast(holding?.() ? 'event: updating\ndata: updating\n\n' : 'event: change\ndata: change\n\n');
      });
    }, DEBOUNCE_MS);
  });
  watcher.on('error', (err) =>
    console.error(`mr-cast: stopped watching ${dataDir} (${err.message}); restart play to resume live reload`),
  );

  const close = () =>
    new Promise((resolve) => {
      closing = true;
      clearInterval(idleTicker);
      clearInterval(keepalive);
      clearTimeout(timer);
      watcher.close();
      for (const c of clients) c.end();
      server.close(() => resolve());
      server.closeAllConnections?.();
    });

  // Tells open players to reload the walkthrough, as after a change to its files.
  const reload = () => broadcast('event: change\ndata: change\n\n');

  return { url: `http://${HOST}:${bound}`, token, close, reload };
}
