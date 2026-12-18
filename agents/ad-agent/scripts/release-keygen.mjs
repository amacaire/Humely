#!/usr/bin/env node
// Creates a release signing key pair (Ed25519). The PRIVATE key is written to the path given, readable by its owner only: keep it OFFLINE (a hardware
// token, a vault, an offline machine), never on an API server. The public key is added to release/release-keys.json, which every agent embeds.
//   node scripts/release-keygen.mjs <private-key-path> <key-id>
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [privatePath, id] = process.argv.slice(2);
if (!privatePath || !/^[a-z0-9-]{3,40}$/.test(id ?? '')) {
  console.error('usage: release-keygen.mjs <private-key-path> <key-id>');
  process.exit(2);
}
if (existsSync(privatePath)) {
  console.error('refused: the private key file already exists');
  process.exit(1);
}
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
writeFileSync(privatePath, privateKey.export({ format: 'pem', type: 'pkcs8' }), { mode: 0o600, flag: 'wx' });
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'release', 'release-keys.json');
const current = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { keys: [] };
current.keys.push({ id, publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), createdAt: new Date().toISOString().slice(0, 10) });
writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
console.log(`public key "${id}" added to release/release-keys.json; private key written to ${privatePath}`);
