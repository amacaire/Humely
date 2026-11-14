import { describe, expect, it } from 'vitest';
import { pdfDownloadName } from './report-pdf';

const res = (header: string | null) => ({ headers: new Headers(header === null ? {} : { 'Content-Disposition': header }) });

describe('pdfDownloadName', () => {
  it('uses the name the server gave the file', () => {
    expect(pdfDownloadName(res('attachment; filename="rapport-simulations-delmas-2026-08-17_2026-11-14.pdf"'), 'x.pdf')).toBe('rapport-simulations-delmas-2026-08-17_2026-11-14.pdf');
    expect(pdfDownloadName(res('attachment; filename=rapport-direction-acme-2026-11-14.pdf'), 'x.pdf')).toBe('rapport-direction-acme-2026-11-14.pdf');
  });
  it('falls back when the header is absent', () => {
    expect(pdfDownloadName(res(null), 'rapport.pdf')).toBe('rapport.pdf');
  });
  it('never trusts a name that is not a plain .pdf file name (no path, no other extension)', () => {
    expect(pdfDownloadName(res('attachment; filename="../../evil.pdf"'), 'rapport.pdf')).toBe('rapport.pdf');
    expect(pdfDownloadName(res('attachment; filename="rapport.exe"'), 'rapport.pdf')).toBe('rapport.pdf');
    expect(pdfDownloadName(res('attachment; filename="rapport é.pdf"'), 'rapport.pdf')).toBe('rapport.pdf');
  });
});
