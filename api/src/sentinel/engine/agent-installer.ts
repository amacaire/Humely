/**
 * The single-file installer `HumelySentinelSetup-<version>.exe`: the verified agent executable, byte for byte, followed by the organisation's
 * deployment document and a fixed trailer. Same layout as agents/ad-agent/src/installer.mjs, which reads it (both are tested against it):
 *
 *   [agent executable][deployment JSON, UTF-8][u32 LE: JSON length][u32 LE: format = 1][16 bytes: "HUMELY-SENTINEL1"]
 *
 * Bytes after a PE image are not loaded by Windows, and the agent copies only the executable part into Program Files.
 */
export const INSTALLER_MAGIC = 'HUMELY-SENTINEL1';
export const INSTALLER_TRAILER_SIZE = 24;
export const INSTALLER_FORMAT = 1;
export const INSTALLER_MAX_PAYLOAD = 64 * 1024;

export function installerTail(json: string): Buffer {
  const payload = Buffer.from(json, 'utf8');
  if (payload.length === 0 || payload.length > INSTALLER_MAX_PAYLOAD) throw new Error('deployment document size');
  const trailer = Buffer.alloc(INSTALLER_TRAILER_SIZE);
  trailer.writeUInt32LE(payload.length, 0);
  trailer.writeUInt32LE(INSTALLER_FORMAT, 4);
  trailer.write(INSTALLER_MAGIC, 8, 'ascii');
  return Buffer.concat([payload, trailer]);
}

/**
 * Whether a PE file carries an Authenticode signature (a non-empty security data directory). Appending bytes after a signature would break it, so
 * a signed executable is not turned into a single-file installer this way: the zip package is offered instead. Throws on anything that is not PE.
 */
export function hasAuthenticodeSignature(head: Buffer): boolean {
  if (head.length < 0x40 || head.toString('ascii', 0, 2) !== 'MZ') throw new Error('not a PE file');
  const pe = head.readUInt32LE(0x3c);
  if (pe + 24 > head.length || head.toString('binary', pe, pe + 4) !== 'PE\0\0') throw new Error('not a PE file');
  const optional = pe + 24;
  const magic = head.readUInt16LE(optional);
  const directories = optional + (magic === 0x20b ? 112 : magic === 0x10b ? 96 : -1);
  if (directories < optional) throw new Error('unknown optional header');
  const security = directories + 4 * 8;
  if (security + 8 > head.length) throw new Error('truncated PE header');
  return head.readUInt32LE(security) !== 0 && head.readUInt32LE(security + 4) !== 0;
}
