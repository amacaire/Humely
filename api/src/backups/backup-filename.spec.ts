import { isEncryptedBackup, isValidBackupFilename, parseBackupTimestamp } from './backup-filename';

describe('isValidBackupFilename', () => {
  it('accepts a well-formed backup filename', () => {
    expect(isValidBackupFilename('humely-20260117T093000Z.sql.gz')).toBe(true);
  });

  it('rejects path traversal attempts', () => {
    expect(isValidBackupFilename('../../etc/passwd')).toBe(false);
    expect(isValidBackupFilename('humely-20260117T093000Z.sql.gz/../../../etc/passwd')).toBe(false);
    expect(isValidBackupFilename('..%2f..%2fetc%2fpasswd')).toBe(false);
  });

  it('rejects anything not matching the exact shape backup-db.sh produces', () => {
    expect(isValidBackupFilename('humely-2026-01-17.sql.gz')).toBe(false);
    expect(isValidBackupFilename('humely-20260117T093000Z.sql')).toBe(false);
    expect(isValidBackupFilename('humely-20260117T093000Z.sql.gz.bak')).toBe(false);
    expect(isValidBackupFilename('other-20260117T093000Z.sql.gz')).toBe(false);
    expect(isValidBackupFilename('')).toBe(false);
  });
});

describe('parseBackupTimestamp', () => {
  it('parses the timestamp embedded in a valid filename', () => {
    const date = parseBackupTimestamp('humely-20260117T093000Z.sql.gz');
    expect(date?.toISOString()).toBe('2026-01-17T09:30:00.000Z');
  });

  it('returns null for an invalid filename rather than throwing', () => {
    expect(parseBackupTimestamp('not-a-backup.txt')).toBeNull();
    expect(parseBackupTimestamp('../../etc/passwd')).toBeNull();
  });
});

describe('encrypted backups (SEC-10)', () => {
  it('accepts the encrypted form, with the same closed shape', () => {
    expect(isValidBackupFilename('humely-20260117T093000Z.sql.gz.cms')).toBe(true);
    expect(isEncryptedBackup('humely-20260117T093000Z.sql.gz.cms')).toBe(true);
    expect(isEncryptedBackup('humely-20260117T093000Z.sql.gz')).toBe(false);
    expect(parseBackupTimestamp('humely-20260117T093000Z.sql.gz.cms')?.toISOString()).toBe('2026-01-17T09:30:00.000Z');
  });
  it('still refuses anything else', () => {
    expect(isValidBackupFilename('humely-20260117T093000Z.sql.gz.cms.part')).toBe(false);
    expect(isValidBackupFilename('humely-20260117T093000Z.sql.gz.cms/../../x')).toBe(false);
    expect(isValidBackupFilename('humely-20260117T093000Z.cms')).toBe(false);
  });
});
