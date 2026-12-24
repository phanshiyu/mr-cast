// What a pull request changes in the dependencies, and which of those changes need a person: a package that newly runs
// code when installed or built, and one that lost its provenance (docs/adr/0056-supply-chain-rules.md). Each package
// is named `npm:name@version` or `cargo:name@version`.

import { cargoVersions } from './cargo-lock.mjs';
import { shippedRoots } from './dependency-release.mjs';
import { code, markdown } from './escape.mjs';
import { changedPackages, parseDocuments, parseLock, shippedVersions } from './pnpm-lock.mjs';

/** Every name@version in all of pnpm-lock.yaml's documents. */
const npmVersions = (lockText) =>
  new Set(parseDocuments(lockText).flatMap((document) => Object.keys(document.packages ?? {})));

const versionsOf = (set, name) =>
  [...set].filter((id) => id.startsWith(`${name}@`)).map((id) => id.slice(name.length + 1));

/**
 * The changed packages in three groups. `before` on each change lists the versions a new one is judged against: the
 * ones it replaced, or else every version the base had.
 */
export function dependencyChanges(base, head) {
  const shipped = ({ lock, manifest }) => shippedVersions(parseLock(lock), shippedRoots(JSON.parse(manifest)));
  const all = { npm: [npmVersions(base.lock), npmVersions(head.lock)] };
  all.cargo = [cargoVersions(base.cargoLock), cargoVersions(head.cargoLock)];
  const users = changedPackages(shipped(base), shipped(head));
  const inUsers = new Set(users.map((change) => change.name));
  const judged = (ecosystem, changes) =>
    changes.map((change) => ({
      ecosystem,
      ...change,
      before: change.from.length ? change.from : versionsOf(all[ecosystem][0], change.name),
    }));
  return {
    'npm packages users install': judged('npm', users),
    'Rust crates built into the engine': judged('cargo', changedPackages(...all.cargo)),
    'npm packages used to build and test': judged(
      'npm',
      changedPackages(...all.npm).filter((change) => !inUsers.has(change.name)),
    ),
  };
}

/**
 * The crates that run code while the engine is built, from `cargo metadata`: those with a build script, procedural
 * macros, and whatever a build script or a procedural macro is itself built from.
 */
export function buildTimeCrates({ packages, resolve }) {
  const kinds = new Map(packages.map((p) => [p.id, p.targets.flatMap((target) => target.kind)]));
  const nodes = new Map(resolve.nodes.map((node) => [node.id, node]));
  const uses = (node, kind) => node.deps.filter((d) => d.dep_kinds.some((k) => k.kind === kind)).map((d) => d.pkg);
  const queue = resolve.nodes.flatMap((node) => [
    ...(kinds.get(node.id).includes('proc-macro') ? [node.id] : []),
    ...uses(node, 'build'),
  ]);
  const running = new Set();
  for (const id of queue) {
    if (running.has(id)) continue;
    running.add(id);
    // A normal dependency of code that runs at build time runs with it; its kind is null.
    queue.push(...uses(nodes.get(id), null));
  }
  const runs = packages.filter((p) => running.has(p.id) || kinds.get(p.id).includes('custom-build'));
  return new Set(runs.map((p) => `${p.name}@${p.version}`));
}

/** Whether any dependency was added, removed or moved. */
export const hasChanges = (groups) => Object.values(groups).some((changes) => changes.length);

/** Every package whose registry facts the report needs. */
export function packagesToLookUp(groups) {
  const changes = Object.values(groups).flat();
  return [
    ...new Set(
      changes.flatMap(({ ecosystem, name, to, before }) =>
        [...to, ...(to.length ? before : [])].map((version) => `${ecosystem}:${name}@${version}`),
      ),
    ),
  ].sort();
}

/**
 * The changes a person has to accept. `facts` gives each package `runsCode`, `provenance` and `trustedPublisher`;
 * `accepted` is .github/dependency-exceptions.json, a reason per package under each kind.
 */
export function violations(groups, facts, accepted = {}) {
  const found = [];
  const add = (kind, id, message) => {
    if (!accepted[kind]?.[id] && !found.some((v) => v.kind === kind && v.id === id)) found.push({ kind, id, message });
  };
  for (const { ecosystem, name, to, before } of Object.values(groups).flat()) {
    const old = before.map((version) => facts.get(`${ecosystem}:${name}@${version}`));
    for (const version of to) {
      const id = `${ecosystem}:${name}@${version}`;
      const now = facts.get(id);
      if (now.runsCode && !old.some((f) => f.runsCode)) {
        add('new-build-script', id, 'runs code when installed or built, and no earlier version did');
      }
      for (const [field, what] of [
        ['provenance', 'provenance'],
        ['trustedPublisher', 'trusted publishing'],
      ]) {
        if (!now[field] && old.some((f) => f[field])) add('lost-provenance', id, `lost ${what}`);
      }
    }
  }
  return found;
}

// Names and versions come from the lock files, so they are escaped on their way into the comment.
const list = (versions) => versions.map(markdown).join(', ');

function row({ ecosystem, name, from, to }, facts) {
  const change = !from.length
    ? `added ${list(to)}`
    : !to.length
      ? `removed ${list(from)}`
      : `${list(from)} → ${list(to)}`;
  const notes = to.flatMap((version) => {
    const f = facts.get(`${ecosystem}:${name}@${version}`);
    // Most crates have never had trusted publishing, so saying so on each one would hide the ones that lost it.
    const bare = ecosystem === 'npm' && !f.provenance && !f.trustedPublisher;
    return [f.runsCode && 'runs code at install or build', bare && 'no provenance'];
  });
  return `| ${code(name)} | ${change} | ${[...new Set(notes.filter(Boolean))].join(', ')} |`;
}

/** The report as Markdown, cut to fit a pull request comment. */
export function report(groups, facts, found, limit = 60000) {
  const lines = ['## Dependency changes', ''];
  if (!hasChanges(groups)) return [...lines, 'No dependency changes.'].join('\n');
  if (found.length) {
    lines.push('**Needs a person before it can merge:**', '', ...found.map((v) => `- ${code(v.id)} ${v.message}`), '');
    lines.push('To accept one, add it with a reason to `.github/dependency-exceptions.json`.', '');
  } else {
    lines.push('No new install or build script, and no lost provenance.', '');
  }
  for (const [title, changes] of Object.entries(groups)) {
    lines.push(`### ${title}: ${changes.length}`, '');
    if (changes.length) {
      lines.push('| Package | Change | Notes |', '| --- | --- | --- |', ...changes.map((c) => row(c, facts)), '');
    }
  }
  const text = lines.join('\n');
  return text.length <= limit ? text : `${text.slice(0, limit)}\n\n(cut; the job summary has the full report)`;
}
