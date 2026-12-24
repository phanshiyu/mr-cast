// What the npm registry and crates.io say about one published version: whether installing it runs a script, and
// whether it came with provenance or was published by a trusted publisher.

import { packageId } from './package-id.mjs';

const HEADERS = { 'user-agent': 'mr-cast-dependency-report (CI)' };
const INSTALL_SCRIPTS = ['preinstall', 'install', 'postinstall'];

async function json(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
    if (response.ok) return response.json();
    if (attempt === 3) throw new Error(`${url} answered ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
}

async function npmFacts(name, version) {
  const published = await json(`https://registry.npmjs.org/${name}/${version}`);
  return {
    runsCode: INSTALL_SCRIPTS.some((script) => published.scripts?.[script]),
    provenance: Boolean(published.dist?.attestations?.provenance),
    trustedPublisher: Boolean(published._npmUser?.trustedPublisher),
  };
}

async function crateFacts(name, version, builds) {
  const published = await json(`https://crates.io/api/v1/crates/${name}/${version}`);
  // crates.io asks automated clients for no more than one request a second.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return {
    runsCode: builds.has(`${name}@${version}`),
    provenance: false,
    trustedPublisher: Boolean(published.version.trustpub_data),
  };
}

/** The facts for each `npm:name@version` or `cargo:name@version`; `builds` names the crates that run at build time. */
export async function packageFacts(ids, builds) {
  const facts = new Map();
  for (const id of ids) {
    const [ecosystem] = id.split(':', 1);
    // The name and version go into a registry URL, so nothing else is asked about.
    const parts = packageId(id.slice(ecosystem.length + 1));
    if (!parts || parts.id !== id.slice(ecosystem.length + 1))
      throw new Error(`${id} is not a package name and a version`);
    const { name, version } = parts;
    const found = ecosystem === 'npm' ? await npmFacts(name, version) : await crateFacts(name, version, builds);
    facts.set(id, found);
  }
  return facts;
}
