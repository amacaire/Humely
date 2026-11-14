import { describe, expect, it } from 'vitest';
import { IMPORT_COLUMNS, buildImportTemplate } from './employee-import-template';

describe('employee import template', () => {
  const text = buildImportTemplate();
  const lines = text.replace(/^﻿/, '').trim().split('\r\n');

  it('starts with a byte-order mark and uses the exact column names the API reads', () => {
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe('email;first_name;last_name;department;groups');
    expect(IMPORT_COLUMNS.map((c) => c.name)).toEqual(['email', 'first_name', 'last_name', 'department', 'groups']);
  });
  it('gives example lines with as many cells as there are columns', () => {
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines.slice(1)) expect(line.split(';')).toHaveLength(IMPORT_COLUMNS.length);
  });
  it('only marks the e-mail as required', () => {
    expect(IMPORT_COLUMNS.filter((c) => c.required).map((c) => c.name)).toEqual(['email']);
  });
});
