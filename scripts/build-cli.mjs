// Bundles the two modules of src/ that the CLI runs into dist/cli/: the highlighter `render` and `still` colour code
// with, and the layout report `validate` checks text against. A package then needs no esbuild at runtime; a checkout
// bundles the source itself (bin/lib/engine.mjs, bin/lib/validate-fit.mjs).
//   node scripts/build-cli.mjs [<output folder>]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

await build({
  absWorkingDir: root,
  entryPoints: { highlight: 'src/engine/highlight.ts', report: 'src/utils/report.ts' },
  bundle: true,
  outdir: path.resolve(process.argv[2] ?? path.join(root, 'dist/cli')),
  outExtension: { '.js': '.mjs' },
  format: 'esm',
  platform: 'node',
  target: 'node22',
  logLevel: 'warning',
});
