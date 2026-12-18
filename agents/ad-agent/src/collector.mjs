import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { assertCollectorIntact, collectorLocation, isExecutable } from './embedded.mjs';
import { systemPowerShell } from './protect.mjs';

/** What the collector can tell us about its own failure, as a stable code. Its output (which may name the domain) is never forwarded. */
export function classifyCollectorFailure(stderr) {
  const match = /HUMELY_ERROR:([A-Z_]{1,60})/.exec(String(stderr));
  return match ? match[1] : 'COLLECTOR_FAILED';
}

/** Where and how it failed (step, exception type, HRESULT), for the local log only. A closed alphabet: a message or a directory name cannot pass. */
export function collectorFailureDetail(stderr) {
  return /^HUMELY_DETAIL:(step=[a-z_]{1,40};type=[A-Za-z0-9_]{1,80};hresult=0x[0-9A-F]{8})\r?$/m.exec(String(stderr))?.[1] ?? null;
}

const invalid = (message) => Object.assign(new Error(message), { code: 'COLLECTOR_INVALID_OUTPUT' });

/**
 * The collector's output: JSON Lines since 1.1.0 (one object per line, with its `kind`, ending with a `complete` line), or one JSON document (fixtures,
 * older collectors). JSON Lines without its closing line is a cut-short output: refused, never taken for a complete collection.
 */
export function parseCollectorOutput(stdout) {
  const text = String(stdout).replace(/^\uFEFF/, '').trim();
  // One JSON document first, whatever its layout: a fixture or an older collector may spread it over many lines.
  try {
    const whole = JSON.parse(text);
    if (!whole?.kind) return whole;
  } catch {
    // Not one document: read it as JSON Lines below.
  }
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '');
  const snapshot = { domain: null, users: [], groups: [], complete: null };
  for (const line of lines) {
    let item;
    try {
      item = JSON.parse(line);
    } catch {
      throw invalid('collector output has an unreadable line');
    }
    const { kind, ...rest } = item ?? {};
    if (kind === 'domain') snapshot.domain = rest;
    else if (kind === 'user') snapshot.users.push(rest);
    else if (kind === 'group') snapshot.groups.push(rest);
    else if (kind === 'complete') snapshot.complete = rest;
    else throw invalid('collector output has an unknown line');
  }
  if (!snapshot.domain || !snapshot.complete) throw invalid('collector output is cut short');
  return snapshot;
}
const parse = parseCollectorOutput;

/** Runs the one read-only script shipped with the agent, always the same file, with no argument coming from anywhere else. Integrated authentication: no directory password exists here. */
/** How long the directory read may take (FUN-04): 30 minutes by default, `collector.timeoutMinutes` (5 to 240) for a large domain. */
export function collectorTimeoutMs(config) {
  const minutes = Number(config?.collector?.timeoutMinutes ?? 30);
  return (Number.isInteger(minutes) && minutes >= 5 && minutes <= 240 ? minutes : 30) * 60_000;
}

export function runPowerShellCollector(exec = execFile, timeoutMs = 30 * 60_000, script = collectorLocation()) {
  return new Promise((resolve, reject) => {
    exec(systemPowerShell(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned', '-File', script], { maxBuffer: 1024 * 1024 * 1024, timeout: timeoutMs, windowsHide: true }, (error, stdout, stderr) => {
      if (error) return reject(Object.assign(new Error('collector failed'), { code: classifyCollectorFailure(stderr), detail: collectorFailureDetail(stderr) }));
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
  // The executable checks the installed script against its own embedded copy before every run (it sits in Program Files, but a check costs nothing).
  if (mode === 'powershell') return () => runPowerShellCollector(execFile, collectorTimeoutMs(config), isExecutable() ? assertCollectorIntact() : collectorLocation());
  if (mode === 'fixture') return () => readFixture(config.collector.path);
  throw new Error(`unknown collector mode: ${mode}`);
}
