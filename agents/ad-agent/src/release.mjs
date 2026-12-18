import { createHash, createPublicKey, verify } from 'node:crypto';
import RELEASE_KEYS from '../release/release-keys.json' with { type: 'json' };

/**
 * Release integrity. Every release ships a manifest.json (version, files, SHA-256) and manifest.sig, an Ed25519 signature of the manifest's exact bytes
 * by Humely's release key. That key is kept offline, never on the API servers: a compromised server can serve a file, not a valid signature.
 * The agent embeds the public keys (release/release-keys.json) and accepts an update only if:
 *   - the manifest is signed by one of them,
 *   - its version is strictly newer than the running one (no downgrade, no replay of an older vulnerable release),
 *   - every file it installs matches the manifest's SHA-256.
 */
export const PRODUCT = 'humely-sentinel-agent';

export function parseVersion(value) {
  const match = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(value ?? ''));
  return match ? match.slice(1).map(Number) : null;
}

/** -1, 0, 1; an unreadable version sorts lowest. */
export function compareVersions(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

export const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');

export function releaseKeys() {
  return Array.isArray(RELEASE_KEYS?.keys) ? RELEASE_KEYS.keys : [];
}

/** Verifies the signature and the shape. Returns the parsed manifest. Throws a coded error otherwise. */
export function verifyManifest(manifestBytes, signatureText, keys = releaseKeys()) {
  const fail = (code) => Object.assign(new Error(code), { code });
  const signature = Buffer.from(String(signatureText ?? '').trim(), 'base64');
  if (signature.length !== 64) throw fail('UPDATE_SIGNATURE_INVALID');
  const signedBy = keys.find((entry) => {
    try {
      return verify(null, manifestBytes, createPublicKey({ key: Buffer.from(entry.publicKey, 'base64'), format: 'der', type: 'spki' }), signature);
    } catch {
      return false;
    }
  });
  if (!signedBy) throw fail('UPDATE_SIGNATURE_INVALID');
  let manifest;
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8'));
  } catch {
    throw fail('UPDATE_INVALID');
  }
  if (manifest?.product !== PRODUCT || !parseVersion(manifest.version) || !Array.isArray(manifest.files)) throw fail('UPDATE_INVALID');
  for (const file of manifest.files) {
    if (typeof file?.name !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(file.name) || !/^[0-9a-f]{64}$/.test(file.sha256 ?? '')) throw fail('UPDATE_INVALID');
  }
  return { ...manifest, keyId: signedBy.id };
}

/** The whole decision for one file of a verified manifest. */
export function checkUpdate({ manifest, currentVersion, fileName, fileBytes }) {
  const fail = (code) => Object.assign(new Error(code), { code });
  if (compareVersions(manifest.version, currentVersion) <= 0) throw fail('UPDATE_DOWNGRADE');
  const entry = manifest.files.find((file) => file.name === fileName);
  if (!entry) throw fail('UPDATE_INVALID');
  if (sha256(fileBytes) !== entry.sha256) throw fail('UPDATE_HASH_MISMATCH');
  return entry;
}
