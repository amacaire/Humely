"use client";

import { FileDown } from 'lucide-react';
import { useState } from 'react';
import { bearerHeaders, getAccessToken } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import type { RiskPeriodKey } from '../../lib/risk';

async function download(format: 'pdf' | 'csv', period: RiskPeriodKey, groupId: string | null) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/risk/export.${format}?period=${period}${groupId ? `&groupId=${groupId}` : ''}`, { headers: bearerHeaders(getAccessToken()) });
  if (!res.ok) throw new Error('Le rapport n’a pas pu être généré.');
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `rapport-direction${groupId ? '-groupe' : ''}-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** « Rapport direction »: the aggregate report for a general management (PDF), and the same figures as a spreadsheet. Never carries a person. */
export function ReportButton({ period, groupId }: { period: RiskPeriodKey; groupId: string | null }) {
  const toast = useToast();
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);
  const run = async (format: 'pdf' | 'csv') => {
    setBusy(format);
    try { await download(format, period, groupId); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Le rapport n’a pas pu être généré.'); } finally { setBusy(null); }
  };
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => void run('pdf')} disabled={busy !== null} title="Rapport agrégé pour la direction : maturité, quatre comportements, tendance, limites et recommandations. Aucune donnée individuelle." className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500">
        <FileDown size={14} aria-hidden />{busy === 'pdf' ? 'Génération…' : 'Rapport direction'}
      </button>
      <button type="button" onClick={() => void run('csv')} disabled={busy !== null} aria-label="Rapport direction au format tableur (CSV)" title="Les mêmes chiffres agrégés, en tableur" className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">{busy === 'csv' ? 'Export…' : 'CSV'}</button>
    </div>
  );
}
