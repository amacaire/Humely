import { crc32, deflateRawSync } from 'node:zlib';

/**
 * Adds one file to an existing ZIP archive without rewriting it: the archive's bytes up to its central directory are kept as they are (they can be
 * streamed from disk), then come the new entry, the old central directory, the new entry's central record and a new end record.
 * Used to put humely-deployment.json in the deployment package at download time, without copying or recompressing 40 MB per download.
 * No ZIP64, no archive comment handling beyond reading it: the package Humely builds has neither.
 */
export type ZipLayout = { centralOffset: number; centralSize: number; entries: number; endOffset: number };

export function readZipLayout(tail: Buffer, fileSize: number): ZipLayout {
  // The end record is in the last 22 + 65535 bytes; the tail given must contain it.
  for (let at = tail.length - 22; at >= 0; at -= 1) {
    if (tail.readUInt32LE(at) !== 0x06054b50) continue;
    const entries = tail.readUInt16LE(at + 10);
    const centralSize = tail.readUInt32LE(at + 12);
    const centralOffset = tail.readUInt32LE(at + 16);
    const endOffset = fileSize - tail.length + at;
    if (centralOffset + centralSize !== endOffset || entries === 0xffff) throw new Error('unsupported zip layout');
    return { centralOffset, centralSize, entries, endOffset };
  }
  throw new Error('not a zip archive');
}

/** What follows the kept head (bytes [0, centralOffset) of the original): new local entry + old central directory + new central record + new end. */
export function appendEntryTail(layout: ZipLayout, centralDirectory: Buffer, name: string, data: Buffer, date = new Date()): Buffer {
  if (centralDirectory.length !== layout.centralSize) throw new Error('central directory size mismatch');
  const nameBytes = Buffer.from(name, 'utf8');
  const compressed = deflateRawSync(data);
  const crc = crc32(data) >>> 0;
  const dosTime = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2);
  const dosDate = ((date.getUTCFullYear() - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(dosTime, 10);
  local.writeUInt16LE(dosDate, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(0x0314, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(dosTime, 12);
  central.writeUInt16LE(dosDate, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt32LE((0o100600 << 16) >>> 0, 38);
  central.writeUInt32LE(layout.centralOffset, 42);
  const newLocal = Buffer.concat([local, nameBytes, compressed]);
  const newCentral = Buffer.concat([central, nameBytes]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(layout.entries + 1, 8);
  end.writeUInt16LE(layout.entries + 1, 10);
  end.writeUInt32LE(layout.centralSize + newCentral.length, 12);
  end.writeUInt32LE(layout.centralOffset + newLocal.length, 16);
  return Buffer.concat([newLocal, centralDirectory, newCentral, end]);
}

/** Lists the entries of a central directory (name, method, sizes, local header offset). */
export function centralEntries(centralDirectory: Buffer): Array<{ name: string; method: number; compressedSize: number; size: number; crc: number; localOffset: number }> {
  const out: Array<{ name: string; method: number; compressedSize: number; size: number; crc: number; localOffset: number }> = [];
  for (let at = 0; at + 46 <= centralDirectory.length; ) {
    if (centralDirectory.readUInt32LE(at) !== 0x02014b50) throw new Error('bad central directory');
    const nameLength = centralDirectory.readUInt16LE(at + 28);
    const extraLength = centralDirectory.readUInt16LE(at + 30);
    const commentLength = centralDirectory.readUInt16LE(at + 32);
    out.push({ method: centralDirectory.readUInt16LE(at + 10), crc: centralDirectory.readUInt32LE(at + 16), compressedSize: centralDirectory.readUInt32LE(at + 20), size: centralDirectory.readUInt32LE(at + 24), localOffset: centralDirectory.readUInt32LE(at + 42), name: centralDirectory.toString('utf8', at + 46, at + 46 + nameLength) });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return out;
}
