#!/usr/bin/env node
// SEC-09: the SHA-256 of every file of the agent package, in the `sha256sum` format. Publish the output apart from the package (on Humely's site, in the
// release notes): a checksum shipped inside the package proves nothing, since whoever alters the files can alter it too.
//   node scripts/checksums.mjs > SHA256SUMS            (Humely, when releasing)
//   Get-FileHash -Algorithm SHA256 <file>               (client, before installing: compare with the published list)
// This covers the agent's source form (agents 1.1 run with Node.js). The executable release has its own SHA256SUMS, made by scripts/build.mjs and covered by
// the signed manifest (manifest.json + manifest.sig), which Humely's server and the installed agent both verify.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHIPPED = ['package.json', 'config.example.json', 'collector', 'src'];

async function* files(path) {
  const entries = await readdir(path, { withFileTypes: true }).catch(() => null);
  if (!entries) {
    yield path;
    return;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) yield* files(join(path, entry.name));
}

for (const item of SHIPPED) {
  for await (const file of files(join(ROOT, item))) {
    const hash = createHash('sha256').update(await readFile(file)).digest('hex');
    console.log(`${hash}  ${relative(ROOT, file).split('\\').join('/')}`);
  }
}
