// Package names and versions, checked before one goes into a folder path or a registry URL. The lock files are input:
// `..`, a slash too many or a `?` would point somewhere else.

const NAME = /^(@[A-Za-z0-9~-][\w.~-]*\/)?[A-Za-z0-9~-][\w.~-]*$/;
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/;

export const isName = (name) => NAME.test(name);
const isVersion = (version) => VERSION.test(version);

/** `name@version`, with or without pnpm's `(peers)` after it, as its parts; null when it is not one. */
export function packageId(key) {
  const id = key.split('(')[0];
  const at = id.lastIndexOf('@');
  const name = id.slice(0, at);
  const version = id.slice(at + 1);
  return at > 0 && isName(name) && isVersion(version) ? { name, version, id } : null;
}
