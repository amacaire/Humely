"use client";

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useT } from '../../../../lib/i18n';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { HelpLink } from '../../../../components/help/HelpLink';
import { IMPORT_TEMPLATE_FILENAME, buildImportTemplate } from '../../../../lib/employee-import-template';
import { decodeCsvBytes, roughRowCount } from '../../../../lib/csv-encoding';
import { buildImportReport } from '../../../../lib/employee-import-report';
import { checkFileBeforeReading, checkFileText, serverFileProblem, unreadableFile, type FileProblem } from '../../../../lib/employee-import-flow';
import { ImportStepper, type ImportStep } from '../../../../components/employees/import/ImportStepper';
import { ImportDropzone, type SelectedFile } from '../../../../components/employees/import/ImportDropzone';
import { CsvTemplateCard } from '../../../../components/employees/import/CsvTemplateCard';
import { ColumnGuide } from '../../../../components/employees/import/ColumnGuide';
import { ImportPreview, type Preview } from '../../../../components/employees/import/ImportPreview';
import { ImportResult, type ImportResultData } from '../../../../components/employees/import/ImportResult';

const download = (name: string, text: string, type = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};

/**
 * Importing people, in three steps: the file, a check that says exactly what will happen (who is new, restored, updated, already here, refused, how many
 * invitations leave, what it does to the subscription's headcount), then the confirmation and a result built from what the API really did. Nothing is
 * written — and nobody is e-mailed — before the confirmation. The file lives in this page's memory only: it is read here, sent for analysis and for the
 * import, and forgotten as soon as the import is done or the page is left.
 */
export default function ImportEmployeesPage() {
  const t = useT();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [step, setStep] = useState<ImportStep>('file');
  const [file, setFile] = useState<SelectedFile | null>(null);
  const [csvText, setCsvText] = useState('');
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<ImportResultData | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // A new step starts at its heading (for the keyboard and screen readers), but never on the first paint.
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    headingRef.current?.focus();
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [step]);

  async function handleFile(chosen: File) {
    setProblem(null); setError(''); setPreview(null); setCsvText('');
    const early = checkFileBeforeReading(chosen, t);
    if (early) { setFile({ name: chosen.name, size: chosen.size, rows: 0, note: '' }); setProblem(early); return; }
    let decoded: ReturnType<typeof decodeCsvBytes>;
    try { decoded = decodeCsvBytes(await chosen.arrayBuffer()); } catch { setFile({ name: chosen.name, size: chosen.size, rows: 0, note: '' }); setProblem(unreadableFile(t)); return; }
    const rows = roughRowCount(decoded.text);
    const note = decoded.encoding === 'windows-1252' ? t('Fichier enregistré en Windows-1252 (Excel) : les accents ont été lus correctement.') : '';
    setFile({ name: chosen.name, size: chosen.size, rows, note });
    const late = checkFileText(decoded.text, rows, t);
    if (late) { setProblem(late); return; }
    setCsvText(decoded.text);
  }

  function clearFile() { setFile(null); setCsvText(''); setProblem(null); setError(''); }

  /** `again`: a second look at the same file from the check step (the import found it no longer does what the check said). */
  async function analyse(again = false) {
    if (analysing || !csvText) return;
    setAnalysing(true); setError(''); setProblem(null);
    try {
      setPreview(await apiFetch<Preview>('/employees/import/preview', { method: 'POST', body: JSON.stringify({ csv: csvText }) }));
      setStep('preview');
    } catch (cause) {
      const message = cause instanceof Error && cause.message ? cause.message : t('Analyse impossible');
      if (again) setError(message);
      else setProblem(serverFileProblem(cause instanceof HttpError ? cause.code : undefined, message, t));
    } finally { setAnalysing(false); }
  }

  async function confirm() {
    if (!preview || importing) return;
    setImporting(true); setError('');
    try {
      const job = await apiFetch<ImportResultData>('/employees/import', { method: 'POST', body: JSON.stringify({ csv: csvText, expectedInvitations: preview.invitations.assignments }) });
      setResult(job); setCsvText(''); setStep('result');
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    } catch (cause) {
      const message = cause instanceof Error && cause.message ? cause.message : t('Import impossible');
      // The file no longer does what the check said (e.g. a course made mandatory meanwhile): look again, and say why.
      if (cause instanceof HttpError && cause.code === 'IMPORT_CHANGED') { setImporting(false); await analyse(true); setError(message); return; }
      setError(message);
    } finally { setImporting(false); }
  }

  function reset() { setStep('file'); setFile(null); setCsvText(''); setPreview(null); setResult(null); setError(''); setProblem(null); }

  // Opened by its URL without the right to add people: say so rather than show a form the API would refuse.
  if (!hasPermission('employees.create')) return <AccessDenied message={t('Importer des employés demande le droit d’ajouter des employés. Contactez un administrateur de votre organisation si vous en avez besoin.')} />;

  const stepTitle: Record<ImportStep, string> = { file: t('Votre fichier'), preview: t('Vérifiez avant de confirmer'), result: t('Bilan de l’import') };

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <Link href="/employees" className="inline-flex min-h-9 items-center gap-2 text-[13px] font-semibold text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{t('Retour aux employés')}</Link>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Importer des employés')}</h2>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-600 dark:text-slate-400">{t('Ajoutez votre équipe à Humely à partir d’un simple fichier CSV. Vous vérifiez tout avant de confirmer : rien n’est enregistré et personne n’est contacté tant que vous n’avez pas validé.')}</p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-200 pb-4 dark:border-slate-700">
          <ImportStepper step={step} />
          <span className="[&>a]:min-h-10"><HelpLink slug="importer-collaborateurs" label={t('Guide : importer vos collaborateurs')} /></span>
        </div>
      </div>

      <h3 ref={headingRef} tabIndex={-1} className="sr-only">{stepTitle[step]}</h3>
      <p role="status" className="sr-only">{t('Étape {n} sur 3 : {title}', { n: step === 'file' ? 1 : step === 'preview' ? 2 : 3, title: stepTitle[step] })}</p>

      <div key={step} className="pt-fade">
        {step === 'file' && (
          <div className="space-y-12">
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <section aria-labelledby="import-file" className="min-w-0">
                <h3 id="import-file" className="mb-3 text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Déposez votre fichier')}</h3>
                <ImportDropzone file={file} problem={problem} analysing={analysing} onFile={(chosen) => void handleFile(chosen)} onClear={clearFile} onAnalyse={() => void analyse()} />
              </section>
              <div className="lg:pt-[34px]"><CsvTemplateCard onDownload={() => download(IMPORT_TEMPLATE_FILENAME, buildImportTemplate())} /></div>
            </div>
            <ColumnGuide />
          </div>
        )}

        {step === 'preview' && preview && (
          <ImportPreview preview={preview} file={file} busy={importing} error={error} onChangeFile={() => { setStep('file'); setPreview(null); setError(''); }} onConfirm={() => void confirm()} onDownload={() => download('apercu-import-employes.csv', buildImportReport(preview.rows))} />
        )}

        {step === 'result' && result && (
          <ImportResult job={result} canSendEmail={preview?.invitations.canSendEmail ?? false} onDownload={() => download('rapport-import-employes.csv', buildImportReport(result.result.rows))} onAgain={reset} />
        )}
      </div>
    </div>
  );
}
