import { existsSync, openSync, readSync, closeSync } from 'node:fs';
import { resolve } from 'node:path';
import { hasAuthenticodeSignature, INSTALLER_MAGIC, INSTALLER_MAX_PAYLOAD, INSTALLER_TRAILER_SIZE, installerTail } from './agent-installer';

/** A minimal PE header: MZ, e_lfanew, "PE\0\0", file header, optional header magic, data directories. */
function peHeader({ pe32Plus = true, security = [0, 0] as [number, number] } = {}) {
  const head = Buffer.alloc(1024);
  head.write('MZ', 0, 'ascii');
  head.writeUInt32LE(0x80, 0x3c);
  head.write('PE\0\0', 0x80, 'binary');
  const optional = 0x80 + 24;
  head.writeUInt16LE(pe32Plus ? 0x20b : 0x10b, optional);
  const dir = optional + (pe32Plus ? 112 : 96) + 4 * 8;
  head.writeUInt32LE(security[0], dir);
  head.writeUInt32LE(security[1], dir + 4);
  return head;
}

describe('single-file installer layout', () => {
  it('puts the document, its length, the format and the magic after the executable', () => {
    const json = JSON.stringify({ schema: 1, enrollmentToken: 'hse_x' });
    const tail = installerTail(json);
    expect(tail.length).toBe(Buffer.byteLength(json) + INSTALLER_TRAILER_SIZE);
    const trailer = tail.subarray(tail.length - INSTALLER_TRAILER_SIZE);
    expect(trailer.readUInt32LE(0)).toBe(Buffer.byteLength(json));
    expect(trailer.readUInt32LE(4)).toBe(1);
    expect(trailer.toString('ascii', 8)).toBe(INSTALLER_MAGIC);
    expect(tail.subarray(0, tail.length - INSTALLER_TRAILER_SIZE).toString('utf8')).toBe(json);
  });

  it('refuses an empty or oversized document', () => {
    expect(() => installerTail('')).toThrow();
    expect(() => installerTail('x'.repeat(INSTALLER_MAX_PAYLOAD + 1))).toThrow();
  });

  it('counts UTF-8 bytes, not characters', () => {
    const tail = installerTail('{"o":"Société"}');
    expect(tail.readUInt32LE(tail.length - INSTALLER_TRAILER_SIZE)).toBe(Buffer.byteLength('{"o":"Société"}', 'utf8'));
  });
});

describe('Authenticode detection', () => {
  it('sees a signature through the security data directory, in PE32+ and PE32', () => {
    expect(hasAuthenticodeSignature(peHeader())).toBe(false);
    expect(hasAuthenticodeSignature(peHeader({ security: [0x5000, 0x2000] }))).toBe(true);
    expect(hasAuthenticodeSignature(peHeader({ pe32Plus: false, security: [0x5000, 0x2000] }))).toBe(true);
    expect(hasAuthenticodeSignature(peHeader({ pe32Plus: false }))).toBe(false);
  });

  it('refuses what is not a PE file', () => {
    expect(() => hasAuthenticodeSignature(Buffer.from('#!/bin/sh\n'.padEnd(200, ' ')))).toThrow('not a PE file');
    const broken = peHeader();
    broken.write('XX', 0x80, 'ascii');
    expect(() => hasAuthenticodeSignature(broken)).toThrow('not a PE file');
  });

  const built = resolve(__dirname, '../../../../agents/ad-agent/dist/releases/1.2.0/HumelySentinelAgent.exe');
  (existsSync(built) ? it : it.skip)('reads the real agent executable: built unsigned (node.exe signature stripped before injection)', () => {
    const fd = openSync(built, 'r');
    const head = Buffer.alloc(4096);
    readSync(fd, head, 0, head.length, 0);
    closeSync(fd);
    expect(hasAuthenticodeSignature(head)).toBe(false);
  });
});
