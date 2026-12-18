import { createHash, createPublicKey, verify } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { centralEntries } from './zip-append';

/**
 * Releases of the AD agent that Humely may hand out. A release folder (built by agents/ad-agent/scripts/build.mjs) holds manifest.json, manifest.sig
 * (Ed25519 by the OFFLINE release key), the files the manifest lists, and the deployment package zip. Humely serves a release only if the signature is
 * valid for one of the published keys and every file, including each file inside the zip, matches the signed SHA-256. The same keys are embedded in
 * the agent, which checks updates the same way: the API server holds no key that could sign a release.
 */
export const RELEASE_PRODUCT = 'humely-sentinel-agent';
export type ReleaseFile = { name: string; sha256: string; size: number };
export type ReleaseManifest = { product: string; version: string; publishedAt: string; runtime?: string; platform?: string; minimumOs?: string; authenticode?: boolean; files: ReleaseFile[] };
export type ReleaseKey = { id: string; publicKey: string };

export const sha256Hex = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
const VERSION = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
const FILE_NAME = /^[A-Za-z0-9._-]{1,80}$/;

export function compareVersions(a: string, b: string): number {
  const x = VERSION.exec(a)?.slice(1).map(Number);
  const y = VERSION.exec(b)?.slice(1).map(Number);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

export class ReleaseError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Signature, then shape. Returns the manifest and the id of the key that signed it. */
export function verifyReleaseManifest(manifestBytes: Buffer, signatureText: string, keys: ReleaseKey[]): ReleaseManifest & { keyId: string } {
  const signature = Buffer.from(signatureText.trim(), 'base64');
  if (signature.length !== 64) throw new ReleaseError('SIGNATURE_INVALID');
  const key = keys.find((entry) => {
    try {
      return verify(null, manifestBytes, createPublicKey({ key: Buffer.from(entry.publicKey, 'base64'), format: 'der', type: 'spki' }), signature);
    } catch {
      return false;
    }
  });
  if (!key) throw new ReleaseError('SIGNATURE_INVALID');
  let manifest: ReleaseManifest;
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8')) as ReleaseManifest;
  } catch {
    throw new ReleaseError('MANIFEST_INVALID');
  }
  if (manifest?.product !== RELEASE_PRODUCT || !VERSION.test(manifest.version) || !Array.isArray(manifest.files) || manifest.files.length === 0) throw new ReleaseError('MANIFEST_INVALID');
  for (const file of manifest.files) if (!FILE_NAME.test(file?.name ?? '') || !/^[0-9a-f]{64}$/.test(file?.sha256 ?? '')) throw new ReleaseError('MANIFEST_INVALID');
  return { ...manifest, keyId: key.id };
}

/**
 * Every file of the package zip under `prefix/` must be either listed in the manifest with the same SHA-256, or the manifest, its signature or
 * SHA256SUMS. Nothing else may be in it. `zip` is the whole archive (read once, at load).
 */
export function verifyPackageZip(zip: Buffer, centralOffset: number, centralSize: number, manifest: ReleaseManifest, manifestBytes: Buffer, signatureBytes: Buffer, prefix: string): number {
  const expected = new Map(manifest.files.map((file) => [`${prefix}/${file.name}`, file.sha256]));
  expected.set(`${prefix}/manifest.json`, sha256Hex(manifestBytes));
  expected.set(`${prefix}/manifest.sig`, sha256Hex(signatureBytes));
  let checked = 0;
  for (const entry of centralEntries(zip.subarray(centralOffset, centralOffset + centralSize))) {
    if (entry.name === `${prefix}/SHA256SUMS`) continue;
    const want = expected.get(entry.name);
    if (!want) throw new ReleaseError('PACKAGE_UNEXPECTED_FILE');
    const local = entry.localOffset;
    if (zip.readUInt32LE(local) !== 0x04034b50) throw new ReleaseError('PACKAGE_INVALID');
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + entry.compressedSize);
    const data = entry.method === 8 ? inflateRawSync(raw) : entry.method === 0 ? raw : null;
    if (!data || sha256Hex(data) !== want) throw new ReleaseError('PACKAGE_HASH_MISMATCH');
    checked += 1;
  }
  if (checked !== expected.size) throw new ReleaseError('PACKAGE_INCOMPLETE');
  return checked;
}
