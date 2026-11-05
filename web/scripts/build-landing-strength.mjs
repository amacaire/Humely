// Builds the tiny script served to simulated landing pages: `api/assets/landing-strength.js`.
// Run: npm run build:landing-strength   (the generated file is committed; a test checks it is in sync).
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, '..', 'api', 'assets', 'landing-strength.js');
mkdirSync(dirname(out), { recursive: true });
const result = await build({
  entryPoints: [resolve(root, 'src/lib/password-health/landing/landing-entry.ts')],
  outfile: out,
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2019',
  platform: 'browser',
  legalComments: 'none',
  logLevel: 'warning',
  // Lite dictionaries only (common passwords + common FR/EN words): the full ones weigh > 2 MB.
  plugins: [{
    name: 'lite-dictionaries',
    setup(b) {
      // Exact package names only (a prefix alias would also capture the deep imports of the lite files themselves).
      b.onResolve({ filter: /^@zxcvbn-ts\/language-(fr|en)$/ }, (args) => ({ path: resolve(root, `src/lib/password-health/landing/lite-language-${args.path.endsWith('fr') ? 'fr' : 'en'}.ts`) }));
    },
  }],
  metafile: true,
});
const bytes = Object.values(result.metafile.outputs)[0].bytes;
console.log(`landing-strength.js: ${(bytes / 1024).toFixed(0)} KiB → ${out}`);
