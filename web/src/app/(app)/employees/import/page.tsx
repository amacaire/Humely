"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { apiFetch } from '../../../../lib/api';

type ImportJob = {
  id: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL_FAILURE' | 'FAILED';
  totalCount: number;
  successCount: number;
  failureCount: number;
  errors: Array<{ row: number; message: string }>;
};

export default function ImportEmployeesPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportJob | null>(null);
  const [error, setError] = useState('');

  function handleFile(file: File) {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result ?? ''));
    reader.readAsText(file);
  }

  async function submit() {
    setLoading(true);
    setError('');
    try {
      const job = await apiFetch<ImportJob>('/employees/import', { method: 'POST', body: JSON.stringify({ csv: csvText }) });
      setResult(job);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Import impossible');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/employees" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux employés</Link>
      <div>
        <h2 className="text-2xl font-semibold text-slate-900">Importer des employés</h2>
        <p className="mt-1 text-sm text-slate-500">Fichier CSV avec les colonnes <code className="rounded bg-slate-100 px-1">email</code>, <code className="rounded bg-slate-100 px-1">first_name</code>, <code className="rounded bg-slate-100 px-1">last_name</code>.</p>
      </div>

      {!result && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
          <FileText size={28} className="mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-700">{fileName || 'Aucun fichier sélectionné'}</p>
          <button onClick={() => fileInputRef.current?.click()} className="mx-auto mt-4 flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <Upload size={15} />Choisir un fichier CSV
          </button>
          {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}
          <button onClick={submit} disabled={!csvText || loading} className="mt-6 w-full rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
            {loading ? 'Import en cours…' : 'Importer'}
          </button>
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <p className="text-sm font-semibold text-slate-900">{result.totalCount} employés détectés</p>
          <p className="mt-2 text-sm text-emerald-700">✓ {result.successCount} valides</p>
          {result.failureCount > 0 && <p className="mt-1 text-sm text-amber-700">⚠ {result.failureCount} erreurs</p>}
          {result.errors.length > 0 && (
            <ul className="mt-4 max-h-48 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
              {result.errors.slice(0, 30).map((err, index) => <li key={index}>Ligne {err.row || '—'} : {err.message}</li>)}
            </ul>
          )}
          <button onClick={() => router.push('/employees')} className="mt-6 w-full rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">Retour aux employés</button>
        </div>
      )}
    </div>
  );
}
