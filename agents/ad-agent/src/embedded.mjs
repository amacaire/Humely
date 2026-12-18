import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The agent runs two ways: as HumelySentinelAgent.exe (a Node single executable application: runtime, code and collector script in one signed file,
 * nothing to install beforehand), or as plain `node src/cli.mjs` (development, tests, agents installed before 1.2.0).
 * In the executable, the collector script is an embedded asset: the copy installed on disk is checked against it before every collection.
 */
const sea = (() => {
  try {
    return process.getBuiltinModule?.('node:sea') ?? null;
  } catch {
    return null;
  }
})();

export const isExecutable = () => Boolean(sea?.isSea?.());

function sourceRoot() {
  try {
    return join(dirname(fileURLToPath(import.meta.url)), '..');
  } catch {
    return null;
  }
}

/** The collector script shipped with this version of the agent (bytes). */
export function embeddedCollector() {
  if (isExecutable()) return Buffer.from(sea.getAsset('Collect-AdSnapshot.ps1'));
  const root = sourceRoot();
  return root ? readFileSync(join(root, 'collector', 'Collect-AdSnapshot.ps1')) : null;
}

/** Where the collector to run is: next to the executable once installed, in the source tree otherwise. */
export function collectorLocation() {
  if (isExecutable()) return join(dirname(process.execPath), 'collector', 'Collect-AdSnapshot.ps1');
  const root = sourceRoot();
  return root ? join(root, 'collector', 'Collect-AdSnapshot.ps1') : null;
}

export const sha256Hex = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Refuses to run a collector that is not, byte for byte, the one this agent was released with. */
export function assertCollectorIntact(path = collectorLocation(), expected = embeddedCollector(), read = readFileSync) {
  let actual;
  try {
    actual = read(path);
  } catch {
    throw Object.assign(new Error('collector missing'), { code: 'COLLECTOR_MISSING' });
  }
  if (!expected || sha256Hex(actual) !== sha256Hex(expected)) throw Object.assign(new Error('collector altered'), { code: 'COLLECTOR_TAMPERED' });
  return path;
}
