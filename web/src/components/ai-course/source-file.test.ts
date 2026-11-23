import { describe, expect, it } from 'vitest';
import { checkSourceFile, fileTag, formatFileSize, MAX_SOURCE_BYTES, sourceKindOf } from './source-file';

const file = (name: string, size = 1000, type = '') => ({ name, size, type });

describe('sourceKindOf', () => {
  it('recognises a PDF and a text file by extension or by declared type, whatever the case', () => {
    expect(sourceKindOf(file('Charte.PDF'))).toBe('pdf');
    expect(sourceKindOf(file('x', 1, 'application/pdf'))).toBe('pdf');
    expect(sourceKindOf(file('notes.txt'))).toBe('text');
    expect(sourceKindOf(file('notes.MD'))).toBe('text');
    expect(sourceKindOf(file('x', 1, 'text/plain'))).toBe('text');
  });
  it('refuses anything else', () => {
    expect(sourceKindOf(file('photo.png', 1, 'image/png'))).toBeNull();
    expect(sourceKindOf(file('doc.docx'))).toBeNull();
    expect(sourceKindOf(file('archive'))).toBeNull();
  });
});

describe('checkSourceFile', () => {
  it('accepts a usable file, up to exactly 10 Mo', () => {
    expect(checkSourceFile(file('a.pdf'))).toBeNull();
    expect(checkSourceFile(file('a.txt', MAX_SOURCE_BYTES))).toBeNull();
  });
  it('says why a file is refused: format, empty, too big', () => {
    expect(checkSourceFile(file('a.docx'))).toMatch(/format/i);
    expect(checkSourceFile(file('a.pdf', 0))).toMatch(/vide/);
    expect(checkSourceFile(file('a.pdf', MAX_SOURCE_BYTES + 1))).toMatch(/10 Mo/);
  });
});

describe('formatFileSize and fileTag', () => {
  it('writes sizes the French way', () => {
    expect(formatFileSize(512)).toBe('512 o');
    expect(formatFileSize(310 * 1024)).toBe('310 Ko');
    expect(formatFileSize(2.45 * 1024 * 1024)).toBe('2,5 Mo');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3 Mo');
  });
  it('tags a file with its extension', () => {
    expect(fileTag(file('a.pdf'))).toBe('PDF');
    expect(fileTag(file('a.md'))).toBe('MD');
    expect(fileTag(file('weird', 1, 'text/plain'))).toBe('TXT');
  });
});
