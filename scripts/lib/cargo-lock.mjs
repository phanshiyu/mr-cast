// The crates a Cargo.lock holds. The engine's binaries and the player's wasm are compiled from them, so they ship.

/** Every name@version that comes from a registry; the workspace's own crates have no source. */
export function cargoVersions(lockText) {
  const blocks = lockText.split('[[package]]').slice(1);
  return new Set(
    blocks.flatMap((block) => {
      const field = (name) => block.match(new RegExp(`^${name} = "([^"]+)"`, 'm'))?.[1];
      return field('source') ? [`${field('name')}@${field('version')}`] : [];
    }),
  );
}
