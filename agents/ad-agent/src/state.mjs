import { closeSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';

/**
 * What the agent remembers between two runs of its scheduled task: last contact, last collection, enrollment outcome. Not secret (no key, no token,
 * no directory data), but kept in the protected data directory. It is what `status`, install.ps1 and the diagnostic read.
 */
export function readState(file) {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Atomic: written beside, then renamed over, so that a crash never leaves half a file. */
export function writeState(file, patch) {
  const next = { ...readState(file), ...patch, updatedAt: new Date().toISOString() };
  const temp = `${file}.tmp`;
  writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, file);
  return next;
}

/**
 * One agent process at a time on a machine (the scheduled task already says IgnoreNew; a manual run beside it must not collide).
 * A lock older than `staleMs` is from a process that died: it is taken over.
 */
export function acquireLock(file, { staleMs = 6 * 3_600_000, now = Date.now } = {}) {
  try {
    const fd = openSync(file, 'wx', 0o600);
    writeFileSync(fd, JSON.stringify({ pid: process.pid, at: new Date(now()).toISOString() }));
    closeSync(fd);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    let age = 0;
    try {
      age = now() - statSync(file).mtimeMs;
    } catch {
      return acquireLock(file, { staleMs, now });
    }
    if (age < staleMs) return null;
    rmSync(file, { force: true });
    return acquireLock(file, { staleMs, now });
  }
  return () => rmSync(file, { force: true });
}
