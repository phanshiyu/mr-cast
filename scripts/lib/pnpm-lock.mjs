// Reads the parts of pnpm-lock.yaml that say which package versions an install holds, and works out which of them ship.
// A YAML parser reads it, so a value is what pnpm sees however it is quoted or laid out. Every scalar stays a string.

import { parseAllDocuments } from 'yaml';

/** Dev dependencies whose output is in dist/: src/index.css imports tailwindcss, and Vite writes the CSS it builds. */
export const BUNDLED_DEV_DEPENDENCIES = ['tailwindcss'];

/** Every document of the lock file: pnpm's own version first, in a document of its own, then the install's. */
export function parseDocuments(text) {
  return Array.from(parseAllDocuments(text, { schema: 'failsafe' }), (document) => {
    const [problem] = [...document.errors, ...document.warnings];
    if (problem) throw new Error(`pnpm-lock.yaml: ${problem.message}`);
    // pnpm writes no anchors, so an alias is refused rather than followed.
    return document.toJS({ maxAliasCount: 0 });
  }).filter(Boolean);
}

/** The install's own document, the lock file's last. */
export function parseLock(text) {
  return parseDocuments(text).at(-1) ?? {};
}

/** The snapshot a dependency entry names; an alias's version is already a whole `name@version` key. */
export function snapshotKey(name, version) {
  return /^\d/.test(version) || !version.includes('@') ? `${name}@${version}` : version;
}

function plain(key) {
  const peers = key.indexOf('(');
  return peers === -1 ? key : key.slice(0, peers);
}

/**
 * Every name@version that the packages named in `roots` need, found by walking the lock file's snapshots.
 * A root the importer does not list is skipped, so a root that left the lock file shows as removed.
 */
export function shippedVersions(lock, roots) {
  const importer = lock.importers?.['.'] ?? {};
  const direct = { ...importer.devDependencies, ...importer.dependencies };
  const snapshots = lock.snapshots ?? {};
  const seen = new Set();
  const found = new Set();
  const queue = [];
  for (const name of roots) {
    const entry = direct[name];
    if (entry?.version) queue.push(snapshotKey(name, entry.version));
  }
  while (queue.length) {
    const key = queue.pop();
    // Type declarations never run, so a peer such as @types/node does not make a release.
    if (key.startsWith('@types/')) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    found.add(plain(key));
    const snapshot = snapshots[key];
    if (!snapshot || typeof snapshot !== 'object') continue;
    for (const group of [snapshot.dependencies, snapshot.optionalDependencies]) {
      for (const [name, version] of Object.entries(group ?? {})) queue.push(snapshotKey(name, version));
    }
  }
  return found;
}

function byName(versions) {
  const names = new Map();
  for (const entry of versions) {
    const at = entry.lastIndexOf('@');
    const name = entry.slice(0, at);
    if (!names.has(name)) names.set(name, new Set());
    names.get(name).add(entry.slice(at + 1));
  }
  return names;
}

/** The packages whose versions differ between two sets, each with the versions it left and the versions it gained. */
export function changedPackages(before, after) {
  const was = byName(before);
  const now = byName(after);
  const changes = [];
  for (const name of [...new Set([...was.keys(), ...now.keys()])].sort()) {
    const from = [...(was.get(name) ?? [])].filter((v) => !now.get(name)?.has(v)).sort();
    const to = [...(now.get(name) ?? [])].filter((v) => !was.get(name)?.has(v)).sort();
    if (from.length || to.length) changes.push({ name, from, to });
  }
  return changes;
}
