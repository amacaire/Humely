import { closeSync, fstatSync, openSync, readSync, writeSync } from 'node:fs';
import { AgentError } from './errors.mjs';

/**
 * The single-file installer. Humely's server appends the organisation's deployment document to the signed agent executable, after its last byte:
 *
 *   [agent executable, byte for byte as released][deployment JSON, UTF-8][u32 LE: JSON length][u32 LE: format = 1][16 bytes: "HUMELY-SENTINEL1"]
 *
 * Windows loads only the PE sections and the Node runtime finds its own code in a PE resource: bytes after the end of the image are never executed
 * nor read by anything but this module. The installed copy is the executable alone (the first `agentLength` bytes): the deployment document, and the
 * enrollment token in it, never reach Program Files. The same layout is written by the API (engine/agent-installer.ts) and tested on both sides.
 */
export const TRAILER_MAGIC = 'HUMELY-SENTINEL1';
export const TRAILER_SIZE = 24;
export const TRAILER_FORMAT = 1;
export const MAX_EMBEDDED_BYTES = 64 * 1024;

export function installerTrailer(json) {
  const payload = Buffer.from(json, 'utf8');
  if (payload.length === 0 || payload.length > MAX_EMBEDDED_BYTES) throw new AgentError('DEPLOYMENT_INVALID', 'embedded deployment size');
  const tail = Buffer.alloc(TRAILER_SIZE);
  tail.writeUInt32LE(payload.length, 0);
  tail.writeUInt32LE(TRAILER_FORMAT, 4);
  tail.write(TRAILER_MAGIC, 8, 'ascii');
  return Buffer.concat([payload, tail]);
}

/** The deployment document carried by this executable, or null for the plain agent. Reads only the end of the file, never the whole 90 MB. */
export function readEmbeddedDeployment(file = process.execPath) {
  let fd;
  try {
    fd = openSync(file, 'r');
  } catch {
    return null;
  }
  try {
    const size = fstatSync(fd).size;
    if (size <= TRAILER_SIZE) return null;
    const tail = Buffer.alloc(TRAILER_SIZE);
    readSync(fd, tail, 0, TRAILER_SIZE, size - TRAILER_SIZE);
    if (tail.toString('ascii', 8, 24) !== TRAILER_MAGIC) return null;
    const length = tail.readUInt32LE(0);
    if (tail.readUInt32LE(4) !== TRAILER_FORMAT || length === 0 || length > MAX_EMBEDDED_BYTES || length > size - TRAILER_SIZE) throw new AgentError('DEPLOYMENT_INVALID', 'embedded deployment damaged');
    const payload = Buffer.alloc(length);
    readSync(fd, payload, 0, length, size - TRAILER_SIZE - length);
    return { text: payload.toString('utf8'), agentLength: size - TRAILER_SIZE - length };
  } finally {
    closeSync(fd);
  }
}

/** Copies the first `length` bytes of `source` to `destination` (the agent without the installer's deployment document). */
export function copyPrefix(source, destination, length) {
  const input = openSync(source, 'r');
  const output = openSync(destination, 'w');
  try {
    const chunk = Buffer.alloc(1024 * 1024);
    let offset = 0;
    while (offset < length) {
      const read = readSync(input, chunk, 0, Math.min(chunk.length, length - offset), offset);
      if (read <= 0) throw new AgentError('UPDATE_INVALID', 'installer shorter than announced');
      writeSync(output, chunk, 0, read);
      offset += read;
    }
  } finally {
    closeSync(input);
    closeSync(output);
  }
}

/**
 * `/quiet`, `/q`, `/s`, `/silent`, `--quiet` and friends, as deployment tools expect from an installer: a silent install. Anything else is left
 * to the normal argument parser.
 */
const SILENT = new Set(['/quiet', '/q', '/s', '/silent', '/verysilent', '-q', '-s', '--quiet', '--silent', '/qn']);
export function installerArgs(argv) {
  if (argv.length > 0 && argv.every((arg) => SILENT.has(arg.toLowerCase()))) return ['install', '--no-prompt'];
  return null;
}
