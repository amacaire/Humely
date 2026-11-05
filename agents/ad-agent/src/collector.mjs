import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '..', 'collector', 'Collect-AdSnapshot.ps1');

/** What the collector can tell us about its own failure, as a stable code. Its output (which may name the domain) is never forwarded. */
export function classifyCollectorFailure(stderr) {
  const match = /HUMELY_ERROR:([A-Z_]{1,60})/.exec(String(stderr));
  return match ? match[1] : 'COLLECTOR_FAILED';
}

function parse(stdout) {
  try {
    return JSON.parse(String(stdout).replace(/^\uFEFF/, ''));
  } catch {
    throw Object.assign(new Error('collector output is not JSON'), { code: 'COLLECTOR_INVALID_OUTPUT' });
  }
}

/** Runs the one read-only script shipped with the agent, always the same file, with no argument coming from anywhere else. Integrated authentication: no directory password exists here. */
export function runPowerShellCollector(exec = execFile) {
  return new Promise((resolve, reject) => {
    exec('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', SCRIPT], { maxBuffer: 1024 * 1024 * 1024, timeout: 30 * 60_000, windowsHide: true }, (error, stdout, stderr) => {
      if (error) return reject(Object.assign(new Error('collector failed'), { code: classifyCollectorFailure(stderr) }));
      try {
        resolve(parse(stdout));
      } catch (parseError) {
        reject(parseError);
      }
    });
  });
}

/** For tests and dry runs without a domain: a file of synthetic data. */
export async function readFixture(path) {
  return parse(await readFile(path, 'utf8'));
}

export function collectorFor(config) {
  const mode = config.collector?.mode ?? 'powershell';
  if (mode === 'powershell') return () => runPowerShellCollector();
  if (mode === 'fixture') return () => readFixture(config.collector.path);
  throw new Error(`unknown collector mode: ${mode}`);
}
