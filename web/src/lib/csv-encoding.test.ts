import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, roughRowCount } from './csv-encoding';

describe('decodeCsvBytes', () => {
  it('reads UTF-8, dropping a byte-order mark', () => {
    const bytes = new TextEncoder().encode('﻿email;prénom\nrené@x.fr;René');
    expect(decodeCsvBytes(bytes)).toEqual({ text: 'email;prénom\nrené@x.fr;René', encoding: 'utf-8' });
  });
  it('falls back to Windows-1252 when the bytes are not valid UTF-8 (a French Excel export)', () => {
    // "René" in Windows-1252: 0xE9 for é.
    const bytes = new Uint8Array([0x52, 0x65, 0x6e, 0xe9]);
    expect(decodeCsvBytes(bytes)).toEqual({ text: 'René', encoding: 'windows-1252' });
  });
  it('accepts an ArrayBuffer as well', () => {
    expect(decodeCsvBytes(new TextEncoder().encode('a').buffer).text).toBe('a');
  });
});

describe('roughRowCount', () => {
  it('counts data lines without the header or blank lines', () => {
    expect(roughRowCount('email\na@x.fr\n\n b@x.fr \n')).toBe(2);
    expect(roughRowCount('')).toBe(0);
  });
});
