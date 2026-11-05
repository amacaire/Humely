import { bearerHeaders, getAccessToken } from './api';

/**
 * The consolidated report as a file: fetched with the session (POST — the clients are named in the body, which a URL could not hold for a large
 * portfolio) and handed to the browser to save. `ids` absent = every open client the person may export; the answer says how many went in and how
 * many were left out for want of a right (never which).
 */
export async function downloadPortfolioReport(format: 'csv' | 'pdf', scope?: string[] | { ids?: string[]; tag?: string }): Promise<{ clients: number; excluded: number }> {
  const body = Array.isArray(scope) ? { ids: scope } : scope ?? {};
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/portfolio/report/${format}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...bearerHeaders(getAccessToken()) }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('Le fichier n’a pas pu être généré.');
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `portefeuille.${format}`;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  return { clients: Number(res.headers.get('x-report-clients') ?? 0), excluded: Number(res.headers.get('x-report-excluded') ?? 0) };
}
