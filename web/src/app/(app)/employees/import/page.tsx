"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { IMPORT_COLUMNS, IMPORT_TEMPLATE_FILENAME, buildImportTemplate } from '../../../../lib/employee-import-template';
import { HelpLink } from '../../../../components/help/HelpLink';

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
  const [dragActive, setDragActive] = useState(false);
  const [result, setResult] = useState<ImportJob | null>(null);
  const [error, setError] = useState('');
  const { hasPermission } = useAuth();

  function handleFile(file: File) {
    setFileName(file.name);
    setError('');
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

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([buildImportTemplate()], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = IMPORT_TEMPLATE_FILENAME;
    link.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    setResult(null);
    setFileName('');
    setCsvText('');
  }

  // Opened by its URL without the right to add people: say so rather than show a form the API would refuse.
  if (!hasPermission('employees.create')) return <AccessDenied message="Importer des employés demande le droit d’ajouter des employés. Contactez un administrateur de votre organisation si vous en avez besoin." />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/employees" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux employés</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Importer des employés</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Téléchargez le modèle, remplissez-le sans toucher à la première ligne, puis importez-le. Les doublons et les e-mails invalides sont détectés automatiquement, ligne par ligne.</p>
        <p className="mt-2"><HelpLink slug="importer-collaborateurs" label="Guide : importer vos collaborateurs" /></p>
      </div>

      {!result && (
        <section aria-labelledby="import-template" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 id="import-template" className="text-sm font-bold text-slate-900 dark:text-slate-100">1. Téléchargez le modèle</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Un fichier CSV avec les bonnes colonnes et deux lignes d’exemple.</p>
            </div>
            <button type="button" onClick={downloadTemplate} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-400"><Download size={15} aria-hidden />Télécharger le modèle CSV</button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-xs">
              <caption className="sr-only">Colonnes du fichier</caption>
              <thead><tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500"><th scope="col" className="py-2 pr-4 font-bold">Colonne</th><th scope="col" className="py-2 pr-4 font-bold">Obligatoire</th><th scope="col" className="py-2 font-bold">Contenu attendu</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {IMPORT_COLUMNS.map((c) => (
                  <tr key={c.name}><th scope="row" className="py-2 pr-4"><code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[12px] font-semibold text-slate-800 dark:text-slate-200">{c.name}</code></th><td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{c.required ? 'Oui' : 'Non'}</td><td className="py-2 text-slate-500 dark:text-slate-400">{c.hint} <span className="text-slate-400 dark:text-slate-500">Ex. {c.example}</span></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800"><AlertTriangle size={13} aria-hidden className="mt-0.5 shrink-0" />Remplacez ou supprimez les deux lignes d’exemple avant d’importer, et gardez la première ligne (les noms de colonnes) telle quelle. Séparateur virgule ou point-virgule accepté.</p>
        </section>
      )}

      {!result && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">2. Importez votre fichier rempli</h3>
          <div
            onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              const file = event.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition ${dragActive ? 'border-violet-300 bg-violet-50/50' : 'border-slate-200 dark:border-slate-800'}`}
          >
            <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
            <FileText size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">{fileName || 'Glissez un fichier CSV ici'}</p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">ou</p>
            <button onClick={() => fileInputRef.current?.click()} className="mx-auto mt-3 flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload size={15} />Choisir un fichier
            </button>
          </div>
          {error && <p className="mt-4 flex items-center gap-1.5 text-sm text-rose-600"><AlertTriangle size={14} />{error}</p>}
          <button onClick={submit} disabled={!csvText || loading} className="mt-6 w-full rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40">
            {loading ? 'Import en cours…' : 'Importer'}
          </button>
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2">
            {result.failureCount === 0 ? <CheckCircle2 size={18} className="text-emerald-600" /> : <AlertTriangle size={18} className="text-amber-600" />}
            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{result.totalCount} ligne{result.totalCount > 1 ? 's' : ''} traitée{result.totalCount > 1 ? 's' : ''}</p>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-3 text-center">
              <p className="text-xl font-bold text-slate-950 dark:text-slate-100">{result.totalCount}</p>
              <p className="mt-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">Détectées</p>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-center">
              <p className="text-xl font-bold text-emerald-700">{result.successCount}</p>
              <p className="mt-0.5 text-[11px] font-medium text-emerald-600">Importées</p>
            </div>
            <div className={`rounded-xl border p-3 text-center ${result.failureCount > 0 ? 'border-amber-100 bg-amber-50' : 'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800'}`}>
              <p className={`text-xl font-bold ${result.failureCount > 0 ? 'text-amber-700' : 'text-slate-400 dark:text-slate-500'}`}>{result.failureCount}</p>
              <p className={`mt-0.5 text-[11px] font-medium ${result.failureCount > 0 ? 'text-amber-600' : 'text-slate-400 dark:text-slate-500'}`}>Ignorées</p>
            </div>
          </div>
          {result.errors.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Détail des lignes ignorées</p>
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-500 dark:text-slate-400">
                {result.errors.slice(0, 30).map((err, index) => <li key={index}>Ligne {err.row || '—'} : {err.message}</li>)}
              </ul>
            </div>
          )}
          <div className="mt-6 flex gap-2">
            <button onClick={reset} className="flex-1 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Importer un autre fichier</button>
            <button onClick={() => router.push('/employees')} className="flex-1 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">Retour aux employés</button>
          </div>
        </div>
      )}
    </div>
  );
}
