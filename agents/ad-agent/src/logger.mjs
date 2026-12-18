import { appendFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Structured logs (JSON Lines, one file per day) in <data dir>\logs, kept 14 days, plus one readable line on the console.
 * Nothing secret is written: every value goes through redact(), which strips enrollment tokens, PEM keys, base64 blobs and any field named like a secret.
 * The log directory inherits the data directory's ACL (SYSTEM, Administrators and the agent's identity only).
 */
const SECRET_FIELD = /token|secret|password|privatekey|private_key|signature|authorization|dpapi/i;
const TOKEN = /hse_[A-Za-z0-9_-]{8,}/g;
const PEM = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
const LONG_BLOB = /[A-Za-z0-9+/=_-]{120,}/g;
export const RETENTION_DAYS = 14;

export function redactText(value) {
  return String(value).replace(PEM, '[REDACTED_KEY]').replace(TOKEN, 'hse_[REDACTED]').replace(LONG_BLOB, '[REDACTED_BLOB]');
}

export function redact(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactText(value);
  if (typeof value !== 'object') return value;
  if (depth > 5) return '[…]';
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redact(item, depth + 1));
  const out = {};
  for (const [key, item] of Object.entries(value)) out[key] = SECRET_FIELD.test(key) ? '[REDACTED]' : redact(item, depth + 1);
  return out;
}

export function createLogger({ dir = null, console: out = console, now = () => new Date(), quiet = false } = {}) {
  let fileOk = Boolean(dir);
  if (dir) {
    try {
      mkdirSync(dir, { recursive: true });
      prune(dir, now());
    } catch {
      fileOk = false;
    }
  }
  const write = (level, event, fields = {}) => {
    const at = now();
    const record = { at: at.toISOString(), level, event, ...redact(fields) };
    if (fileOk) {
      try {
        appendFileSync(join(dir, `agent-${at.toISOString().slice(0, 10)}.log`), `${JSON.stringify(record)}\n`, { mode: 0o640 });
      } catch {
        fileOk = false;
      }
    }
    if (quiet && level === 'info') return;
    const extra = Object.entries(record).filter(([key]) => !['at', 'level', 'event'].includes(key)).map(([key, item]) => `${key}=${typeof item === 'object' ? JSON.stringify(item) : item}`).join(' ');
    (level === 'error' ? out.error : out.log).call(out, `${record.at} ${level.toUpperCase()} ${event}${extra ? ` ${extra}` : ''}`);
  };
  return { info: (event, fields) => write('info', event, fields), warn: (event, fields) => write('warn', event, fields), error: (event, fields) => write('error', event, fields) };
}

/** Deletes agent-YYYY-MM-DD.log files older than the retention. Only files with that exact name are touched. */
export function prune(dir, now = new Date()) {
  const limit = now.getTime() - RETENTION_DAYS * 86_400_000;
  for (const name of readdirSync(dir)) {
    const match = /^agent-(\d{4}-\d{2}-\d{2})\.log$/.exec(name);
    if (match && Date.parse(`${match[1]}T00:00:00Z`) < limit) rmSync(join(dir, name), { force: true });
  }
}
