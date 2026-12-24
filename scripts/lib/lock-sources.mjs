// What in pnpm-lock.yaml does not come from the npm registry with a checksum: a tarball URL, a git repository, a
// folder, an entry with no sha512 integrity, or one package under another's name that package.json does not ask for
// (docs/adr/0056-supply-chain-rules.md). Anything it does not recognise is reported.

import { packageId } from './package-id.mjs';
import { parseDocuments, snapshotKey } from './pnpm-lock.mjs';

const GROUPS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'packageManagerDependencies',
  'configDependencies',
];
// A version range holds none of these; every protocol, URL, repository and path does, or ends as an archive.
const ELSEWHERE = /[:/\\]|\.(git|tgz|tar|tar\.gz)$/;

/** The aliases package.json declares, `"name": "npm:real@range"`: each installed name and the package it stands for. */
function declaredAliases(manifest) {
  const specs = Object.entries({
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.optionalDependencies,
  });
  return new Map(
    specs.flatMap(([name, spec]) => {
      const real = String(spec).match(/^npm:((@[^/@]+\/)?[^/@]+)/)?.[1];
      return real ? [[name, { spec, real }]] : [];
    }),
  );
}

/** What is wrong with a dependency on `name` that the lock file resolves to `value`. */
function referenceProblem(name, value, packages, aliases) {
  const found = typeof value === 'string' ? packageId(snapshotKey(name, value)) : null;
  if (!found) return `${name} resolves to ${value}, not a registry version`;
  if (found.name !== name && aliases.get(name)?.real !== found.name) {
    return `${name} is an alias of ${found.name}, which package.json does not declare`;
  }
  return packages[found.id] ? null : `${name} resolves to ${found.id}, which has no package entry`;
}

function packageProblem(key, info) {
  if (packageId(key)?.id !== key) return `${key} is not a name and a registry version`;
  const resolution = info?.resolution ?? {};
  const other = Object.keys(resolution).filter((field) => field !== 'integrity');
  if (other.length) return `${key} is resolved by ${other.join(', ')}, not by the registry`;
  return String(resolution.integrity).startsWith('sha512-') ? null : `${key} has no sha512 integrity`;
}

function importerProblems(importer, packages, aliases) {
  return Object.entries(importer ?? {}).flatMap(([group, entries]) => {
    if (!GROUPS.includes(group)) return [`the lock file holds ${group}, which this check does not read`];
    return Object.entries(entries).flatMap(([name, entry]) => {
      const specifier = String(entry?.specifier);
      if (ELSEWHERE.test(specifier) && aliases.get(name)?.spec !== specifier) {
        return [`${name} asks for ${specifier}, not a registry version`];
      }
      return referenceProblem(name, entry?.version, packages, aliases) ?? [];
    });
  });
}

function snapshotProblems(key, snapshot, packages, aliases) {
  const found = packageId(key);
  if (!found || !packages[found.id]) return [`the snapshot ${key} has no package entry`];
  return ['dependencies', 'optionalDependencies'].flatMap((group) =>
    Object.entries(snapshot?.[group] ?? {}).flatMap(
      ([name, value]) => referenceProblem(name, value, packages, aliases) ?? [],
    ),
  );
}

/** One line for each entry that breaks the rule; none when the lock file holds only registry packages. */
export function lockSourceProblems(lockText, manifest = {}) {
  const aliases = declaredAliases(manifest);
  return parseDocuments(lockText).flatMap(({ importers, packages = {}, snapshots }) => [
    ...Object.values(importers ?? {}).flatMap((importer) => importerProblems(importer, packages, aliases)),
    ...Object.entries(packages).flatMap(([key, info]) => packageProblem(key, info) ?? []),
    ...Object.entries(snapshots ?? {}).flatMap(([key, snapshot]) => snapshotProblems(key, snapshot, packages, aliases)),
  ]);
}
