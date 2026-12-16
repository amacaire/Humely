// Pure, dependency-free validation for backup file names — the one thing that stands between an admin
// download request and a path-traversal read of an arbitrary file on disk. A filename that doesn't match
// this exact shape (as produced by backup-db.sh / database-backup.service.ts) is never resolved to a path.

// `.sql.gz.cms`: the same dump, encrypted for an offline key (SEC-10, see scripts/README-backups.md).
const BACKUP_FILENAME_PATTERN = /^humely-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z\.sql\.gz(\.cms)?$/;

export const isEncryptedBackup = (name: string) => name.endsWith('.sql.gz.cms');

export function isValidBackupFilename(name: string): boolean {
  return BACKUP_FILENAME_PATTERN.test(name);
}

/** Null for anything that doesn't match the expected shape — never throws, since this is used to filter a
 * directory listing that could contain unrelated files (a stray .gitkeep, an old manual dump). */
export function parseBackupTimestamp(name: string): Date | null {
  const match = BACKUP_FILENAME_PATTERN.exec(name);
  if (!match) return null;
  const [, year, month, day, hour, minute, second] = match;
  const iso = `${year}-${month}-${day}T${hour}:${minute}:${second}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}
