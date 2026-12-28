// The licence texts of what the package ships, put together by scripts/notices.mjs. A package with no text, or a
// licence that engine/deny.toml does not allow, stops it.

/** The licence list and per-crate exceptions of engine/deny.toml's [licenses] table. */
export function allowedLicences(denyToml) {
  const table = /^\[licenses\]\n([\s\S]*?)(?=^\[|(?![\s\S]))/m.exec(denyToml)?.[1] ?? '';
  const quoted = (text) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const allow = quoted(/^allow = \[([\s\S]*?)\]/m.exec(table)?.[1] ?? '');
  if (!allow.length) throw new Error('engine/deny.toml allows no licence');
  const exceptions = new Map(
    [...table.matchAll(/crate = "([^"]+)", allow = \[([^\]]*)\]/g)].map((m) => [m[1], quoted(m[2])]),
  );
  return { allow, exceptions };
}

/** Whether an SPDX expression can be met with `allowed`: one side of OR, both sides of AND. */
export function permits(expression, allowed) {
  // Cargo once took `/` for OR. An exception only adds permission, so the licence without it decides.
  const tokens =
    expression
      .replace(/\//g, ' OR ')
      .replace(/ WITH [\w.-]+/g, '')
      .match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  const atom = () => {
    const token = tokens[at++];
    if (token !== '(') return allowed.includes(token);
    const value = either();
    at++;
    return value;
  };
  const both = () => {
    let value = atom();
    while (tokens[at] === 'AND') {
      at++;
      value = atom() && value;
    }
    return value;
  };
  const either = () => {
    let value = both();
    while (tokens[at] === 'OR') {
      at++;
      value = both() || value;
    }
    return value;
  };
  return tokens.length > 0 && either();
}

/**
 * The notices file: what ships, then each licence text once with the packages it came with.
 * `packages` are { kind, name, version, licence, source, texts: [{ file, text }] }.
 */
export function notices(packages, { allow, exceptions }) {
  const problems = packages.flatMap((p) => {
    const id = [p.kind, p.name, p.version].filter(Boolean).join(' ');
    const allowed = [...allow, ...((p.kind === 'crate' && exceptions.get(p.name)) || [])];
    return [
      ...(permits(p.licence ?? '', allowed) ? [] : [`${id}: the licence "${p.licence}" is not allowed`]),
      ...(p.texts.length ? [] : [`${id}: no licence text`]),
    ];
  });
  if (problems.length) throw new Error(problems.join('\n'));

  const id = (p) => [p.name, p.version].filter(Boolean).join(' ');
  const sorted = [...packages].sort((a, b) => (`${a.kind} ${id(a)}` < `${b.kind} ${id(b)}` ? -1 : 1));
  const texts = new Map();
  for (const p of sorted) {
    for (const { file, text } of p.texts) {
      const body = text.replace(/\r\n?/g, '\n').trim();
      const users = texts.get(body) ?? [];
      users.push(`${id(p)}: ${file}`);
      texts.set(body, users);
    }
  }
  const rule = '-'.repeat(100);
  return [
    "Licences of the third-party code that ships with mr-cast, written by scripts/notices.mjs from each package's own",
    'files. THIRD-PARTY-NOTICES.md says more about the parts that need it. A package under MPL-2.0 or EPL-2.0 is',
    'unmodified, and its source is at the address beside it.',
    '',
    ...sorted.map((p) => `${p.kind} ${id(p)} (${p.licence}) ${p.source}`.trimEnd()),
    '',
    ...[...texts].flatMap(([body, users]) => [rule, ...users, rule, '', body, '']),
  ].join('\n');
}
