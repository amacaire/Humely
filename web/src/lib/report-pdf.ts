import { getAccessToken, bearerHeaders } from './api';

/**
 * Downloads the Reports PDF (GET /reports/export.pdf, reports.export) for `query` — the Reports page and the dashboard's
 * "for the leadership" export share it, so both hand over the very same document: without a filter it covers the campaigns
 * with final results of the period, exactly the dashboard's figures.
 */
/**
 * The name the server gave the file (organisation and period, group, campaign, archive: ASCII, accents folded, no identifier), or `fallback`
 * when the header is absent or not a plain .pdf name. The browser's own name for a blob would be a random identifier.
 */
export function pdfDownloadName(res: Pick<Response, 'headers'>, fallback: string): string {
  const named = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1];
  return named && /^[A-Za-z0-9_.-]+\.pdf$/.test(named) ? named : fallback;
}

export async function downloadReportPdf(query: string): Promise<void> {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/reports/export.pdf?${query}`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error('Le rapport PDF n’a pas pu être généré.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pdfDownloadName(res, `rapport-sensibilisation-${new Date().toISOString().slice(0, 10)}.pdf`);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Downloads one archived report as a PDF (GET /reports/snapshots/:id/export.pdf, reports.export): exactly the figures frozen when it was generated. */
export async function downloadSnapshotPdf(id: string): Promise<void> {
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/reports/snapshots/${id}/export.pdf`, { headers: bearerHeaders(getAccessToken()) });
  if (!res.ok) throw new Error('Le rapport PDF n’a pas pu être généré.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = pdfDownloadName(res, 'rapport-archive.pdf');
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
