// Builds npm-shrinkwrap.json for the published package from pnpm-lock.yaml, so `npm install -g` gives users the
// versions CI tested and not whatever is newest in each range (docs/adr/0056-supply-chain-rules.md). npm reads a
// dependency's shrinkwrap when it installs from a registry; pnpm and yarn ignore it.

import { isName, packageId } from './package-id.mjs';
import { parseLock, snapshotKey } from './pnpm-lock.mjs';

const REGISTRY = 'https://registry.npmjs.org';

const tarballUrl = (name, version) => `${REGISTRY}/${name}/-/${name.split('/').pop()}-${version}.tgz`;

/** `name@version(peers)` as its parts. An alias's key names the real package, not the name it is installed under. */
function parts(key) {
  const found = packageId(key);
  if (!found) throw new Error(`pnpm-lock.yaml: ${key} is not a package name and a version`);
  return found;
}

/** The folders Node looks in from the package at `path`, nearest first: its own node_modules, then each parent's. */
function lookup(path, name) {
  const found = [];
  for (let at = path; at; at = at.slice(0, Math.max(0, at.lastIndexOf('/node_modules/')))) {
    found.push(`${at}/node_modules/${name}`);
  }
  found.push(`node_modules/${name}`);
  return found;
}

/**
 * What the snapshot `key` depends on. pnpm resolves an optional peer when something else in the lock file has it, but
 * npm does not install one for the package that only says it can use it, so those are left out.
 */
function edgesOf(lock, key) {
  const snapshot = lock.snapshots?.[key];
  const peers = lock.packages?.[parts(key).id]?.peerDependenciesMeta ?? {};
  return ['dependencies', 'optionalDependencies'].flatMap((group) =>
    Object.entries(snapshot?.[group] ?? {})
      .filter(([name]) => peers[name]?.optional !== 'true')
      .map(([name, version]) => {
        if (!isName(name)) throw new Error(`pnpm-lock.yaml: ${name} is not a package name`);
        return { name, version, optional: group === 'optionalDependencies' };
      }),
  );
}

/**
 * Where each package goes. A package sits at the top unless another version of its name, or the same version with
 * other peers, is already on the way up from the package that needs it; then it goes inside that package.
 */
function place(lock, roots) {
  const placed = new Map();
  const queue = roots.map((edge) => ({ from: '', ...edge }));
  for (let i = 0; i < queue.length; i++) {
    const { from, name, version, optional } = queue[i];
    const key = snapshotKey(name, version);
    const seen = lookup(from, name).find((path) => placed.has(path));
    if (seen && placed.get(seen).key === key) {
      placed.get(seen).parents.push({ from, optional });
      continue;
    }
    const path = seen ? `${from}/node_modules/${name}` : `node_modules/${name}`;
    if (placed.has(path)) throw new Error(`Two versions of ${name} at ${path}`);
    // Peers that keep disagreeing around a cycle would nest for ever.
    if (path.split('node_modules/').length > 40) throw new Error(`${name} nests without end at ${path}`);
    placed.set(path, { name, key, parents: [{ from, optional }] });
    for (const edge of edgesOf(lock, key)) queue.push({ from: path, ...edge });
  }
  return placed;
}

/** The paths an install cannot do without: reached from the root by dependencies that are not optional. */
function required(placed) {
  const found = new Set(['']);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [path, { parents }] of placed) {
      if (found.has(path) || !parents.some((p) => !p.optional && found.has(p.from))) continue;
      found.add(path);
      grew = true;
    }
  }
  return found;
}

function specs(edges) {
  return Object.fromEntries(
    edges.map(({ name, version }) => {
      const real = parts(snapshotKey(name, version));
      return [name, real.name === name ? real.version : `npm:${real.id}`];
    }),
  );
}

function entry(lock, { name, key }, optional) {
  const real = parts(key);
  const info = lock.packages?.[real.id];
  const integrity = info?.resolution?.integrity;
  if (!integrity) throw new Error(`pnpm-lock.yaml has no registry integrity for ${real.id}`);
  const edges = edgesOf(lock, key);
  const groups = {
    dependencies: specs(edges.filter((e) => !e.optional)),
    optionalDependencies: specs(edges.filter((e) => e.optional)),
  };
  const out = {
    ...(real.name === name ? {} : { name: real.name }),
    version: real.version,
    resolved: tarballUrl(real.name, real.version),
    integrity,
  };
  if (optional) out.optional = true;
  for (const [group, value] of Object.entries(groups)) if (Object.keys(value).length) out[group] = value;
  for (const field of ['os', 'cpu', 'libc']) if (info[field]) out[field] = [info[field]].flat();
  if (info.engines) out.engines = info.engines;
  return out;
}

/** The npm-shrinkwrap.json for `manifest`, whose dependencies must be the exact versions pnpm-lock.yaml holds. */
export function shrinkwrap(manifest, lockText) {
  const lock = parseLock(lockText);
  const direct = lock.importers?.['.']?.dependencies ?? {};
  const roots = Object.entries(manifest.dependencies ?? {}).map(([name, spec]) => {
    const version = direct[name]?.version;
    if (!version || parts(snapshotKey(name, version)).version !== spec) {
      throw new Error(`${name} is ${spec} in package.json, not the exact version pnpm-lock.yaml holds`);
    }
    return { name, version, optional: false };
  });
  const placed = place(lock, roots);
  const needed = required(placed);
  const root = { name: manifest.name, version: manifest.version, dependencies: manifest.dependencies };
  if (manifest.engines) root.engines = manifest.engines;
  const packages = { '': root };
  for (const path of [...placed.keys()].sort()) packages[path] = entry(lock, placed.get(path), !needed.has(path));
  return { name: manifest.name, version: manifest.version, lockfileVersion: 3, requires: true, packages };
}

/** Whether a package's `os`, `cpu` or `libc` list, with its `!` entries, takes `value`. */
function takes(list, value) {
  const entries = [list ?? []].flat();
  const wanted = entries.filter((entry) => !entry.startsWith('!'));
  return !entries.includes(`!${value}`) && (!wanted.length || wanted.includes(value) || wanted.includes('any'));
}

const forPlatform = ({ os, cpu, libc }, target) =>
  takes(os, target.platform) && takes(cpu, target.arch) && (target.platform !== 'linux' || takes(libc, target.libc));

/** The installed paths that the root's dependencies reach, following what each installed package says it needs. */
function reached(roots, installed) {
  const found = new Set();
  const queue = Object.keys(roots).map((name) => ({ from: '', name }));
  for (let i = 0; i < queue.length; i++) {
    const { from, name } = queue[i];
    const at = lookup(from, name).find((path) => installed.has(path));
    if (!at || found.has(at)) continue;
    found.add(at);
    const { dependencies, optionalDependencies, peerDependencies, peerDependenciesMeta } = installed.get(at);
    const peers = Object.keys(peerDependencies ?? {}).filter((peer) => !peerDependenciesMeta?.[peer]?.optional);
    for (const next of [...Object.keys({ ...dependencies, ...optionalDependencies }), ...peers]) {
      queue.push({ from: at, name: next });
    }
  }
  return found;
}

/**
 * Where an installed tree differs from the shrinkwrap, or holds what this platform has no use for. `installed` maps
 * each installed path to its package.json, and `target` is the platform, arch and libc installed on. A locked
 * optional package may be missing, as another platform's build is.
 */
export function installProblems(locked, installed, target) {
  const wrong = Object.entries(locked.packages).flatMap(([at, entry]) => {
    if (!at) return [];
    const wanted = `${entry.name ?? at.split('node_modules/').pop()}@${entry.version}`;
    const found = installed.get(at);
    if (!found) return entry.optional ? [] : [`${at} is missing, not ${wanted}`];
    const got = `${found.name}@${found.version}`;
    return got === wanted ? [] : [`${at} is ${got}, not ${wanted}`];
  });
  const needed = reached(locked.packages[''].dependencies ?? {}, installed);
  const extra = [...installed].flatMap(([at, manifest]) => {
    if (!locked.packages[at])
      return [`${at} is ${manifest.name}@${manifest.version}, which the shrinkwrap does not hold`];
    if (!forPlatform(manifest, target)) return [`${at} is not for ${target.platform}-${target.arch}`];
    return needed.has(at) ? [] : [`${at} is installed, and no installed package depends on it`];
  });
  return [...wrong, ...extra];
}
