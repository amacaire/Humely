// Reads the bytes of a CSV file as text. A file saved by a French Excel is often Windows-1252, not UTF-8: read as UTF-8 its accents become "�"
// and people are imported as "Ren�e". UTF-8 is tried first, strictly; if the bytes are not valid UTF-8 the file is read as Windows-1252.

export type DecodedCsv = { text: string; encoding: 'utf-8' | 'windows-1252' };

export function decodeCsvBytes(bytes: ArrayBuffer | Uint8Array): DecodedCsv {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(view).replace(/^﻿/, ''), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(view), encoding: 'windows-1252' };
  }
}

/** Data lines of a CSV text (header excluded, blank lines ignored) — only to warn early: the API counts and decides. */
export function roughRowCount(text: string): number {
  return Math.max(0, text.split(/\r?\n/).filter((line) => line.trim().length > 0).length - 1);
}
