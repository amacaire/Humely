import { getAccessToken, bearerHeaders } from './api';

/**
 * Downloads the Reports PDF (GET /reports/export.pdf, reports.export) for `query` — the Reports page and the dashboard's
 * "for the leadership" export share it, so both hand over the very same document: without a filter it covers the campaigns
 * with final results of the period, exactly the dashboard's figures.
 */
export async function downloadReportPdf(query: string): Promise<void> {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/reports/export.pdf?${query}`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error('Le rapport PDF n’a pas pu être généré.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rapport-sensibilisation-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
