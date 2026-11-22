"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, FileText, Mail, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useT } from '../../../../lib/i18n';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { IMPORT_COLUMNS, IMPORT_TEMPLATE_FILENAME, buildImportTemplate } from '../../../../lib/employee-import-template';
import { decodeCsvBytes, roughRowCount } from '../../../../lib/csv-encoding';
import { ACTION_LABELS, buildImportReport, notableRows, summaryWords, type ImportCounts, type ImportRow } from '../../../../lib/employee-import-report';
import { HelpLink } from '../../../../components/help/HelpLink';
import { ToneChip } from '../../../../components/employees/LearningCell';

const MAX_ROWS = 2000;
const MAX_BYTES = 900_000; // the API accepts up to 1 MB of JSON for this route

type Preview = {
  fileRows: number;
  maxRows: number;
  columns: { email: boolean; firstName: boolean; lastName: boolean; department: boolean; groups: boolean };
  counts: ImportCounts & { people: number; toComplete: number };
  invitations: { courses: Array<{ id: string; title: string }>; assignments: number; emails: number; canSendEmail: boolean };
  seats: { billable: number; limit: number | null; adding: number; afterImport: number; fits: boolean };
  rows: ImportRow[];
};
type Result = { id: string; status: string; result: { counts: ImportCounts; toComplete: number; courseAssignments: number; rows: ImportRow[] } };

type Step = 'file' | 'preview' | 'result';
const TONES = { create: 'success', restore: 'info', update: 'info', skip: 'muted', invalid: 'danger' } as const;
const download = (name: string, text: string, type = 'text/csv;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};

/**
 * Importing people, in three steps: the file, a preview that says exactly what will happen (who is new, restored, updated, skipped, refused, how many
 * invitations leave, what it does to the subscription's headcount), then the confirmation and a detailed result. Nothing is written — and nobody is
 * e-mailed — before the second button.
 */
export default function ImportEmployeesPage() {
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [step, setStep] = useState<Step>('file');
  const [fileName, setFileName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [encoding, setEncoding] = useState('');
  const [fileProblem, setFileProblem] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function handleFile(file: File) {
    setFileName(file.name); setError(''); setFileProblem(''); setPreview(null);
    if (file.size > MAX_BYTES) { setCsvText(''); setFileProblem(t('Ce fichier pèse {size} Mo : le maximum est de 0,9 Mo. Découpez-le en plusieurs fichiers.', { size: (file.size / 1_000_000).toFixed(1) })); return; }
    const decoded = decodeCsvBytes(await file.arrayBuffer());
    const rows = roughRowCount(decoded.text);
    setEncoding(decoded.encoding === 'windows-1252' ? t('Fichier enregistré en Windows-1252 (Excel) : les accents ont été lus correctement.') : '');
    if (rows > MAX_ROWS) { setCsvText(''); setFileProblem(t('Ce fichier contient {rows} lignes : le maximum est de {max} par import. Découpez-le en plusieurs fichiers.', { rows, max: MAX_ROWS })); return; }
    setCsvText(decoded.text);
  }

  async function analyse() {
    setBusy(true); setError('');
    try {
      setPreview(await apiFetch<Preview>('/employees/import/preview', { method: 'POST', body: JSON.stringify({ csv: csvText }) }));
      setShowAll(false); setStep('preview');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Analyse impossible'));
    } finally { setBusy(false); }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true); setError('');
    try {
      const job = await apiFetch<Result>('/employees/import', { method: 'POST', body: JSON.stringify({ csv: csvText, expectedInvitations: preview.invitations.assignments }) });
      setResult(job); setStep('result');
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['groups'] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('Import impossible'));
      // The file no longer does what the preview said (e.g. a course made mandatory meanwhile): look again before confirming.
      if (cause instanceof HttpError && cause.code === 'IMPORT_CHANGED') await analyse();
    } finally { setBusy(false); }
  }

  function reset() { setStep('file'); setFileName(''); setCsvText(''); setPreview(null); setResult(null); setError(''); setFileProblem(''); setEncoding(''); }

  // Opened by its URL without the right to add people: say so rather than show a form the API would refuse.
  if (!hasPermission('employees.create')) return <AccessDenied message={t('Importer des employés demande le droit d’ajouter des employés. Contactez un administrateur de votre organisation si vous en avez besoin.')} />;

  const stepper = (
    <ol aria-label={t('Étapes')} className="flex items-center gap-2 text-xs font-semibold">
      {([['file', t('1. Fichier')], ['preview', t('2. Aperçu')], ['result', t('3. Résultat')]] as const).map(([id, label], i) => (
        <li key={id} aria-current={step === id ? 'step' : undefined} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="h-px w-5 bg-slate-200 dark:bg-slate-700" />}
          <span className={step === id ? 'text-slate-950 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'}>{label}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="space-y-6">
      <Link href="/employees" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{t('Retour aux employés')}</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Importer des employés')}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Vous verrez exactement ce qui va se passer avant de confirmer : rien n’est enregistré et personne n’est contacté tant que vous n’avez pas validé.')}</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">{stepper}<HelpLink slug="importer-collaborateurs" label={t('Guide : importer vos collaborateurs')} /></div>
      </div>

      {step === 'file' && (
        <>
          <section aria-labelledby="import-template" className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 id="import-template" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Le modèle')}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Un fichier CSV avec les bonnes colonnes et deux lignes d’exemple, à remplacer. Séparateur virgule ou point-virgule.')}</p>
              </div>
              <button type="button" onClick={() => download(IMPORT_TEMPLATE_FILENAME, buildImportTemplate())} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200"><Download size={15} aria-hidden />{t('Télécharger le modèle')}</button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-xs">
                <caption className="sr-only">{t('Colonnes du fichier')}</caption>
                <thead><tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500"><th scope="col" className="py-2 pr-4 font-bold">{t('Colonne')}</th><th scope="col" className="py-2 pr-4 font-bold">{t('Obligatoire')}</th><th scope="col" className="py-2 font-bold">{t('Contenu attendu')}</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {IMPORT_COLUMNS.map((c) => (
                    <tr key={c.name}><th scope="row" className="py-2 pr-4"><code className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">{c.name}</code></th><td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{c.required ? t('Oui') : t('Non')}</td><td className="py-2 text-slate-500 dark:text-slate-400">{t(c.hint)} <span className="text-slate-400 dark:text-slate-500">{t('Ex. {example}', { example: c.example })}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{t('Jusqu’à {max} lignes par fichier. Gardez la première ligne (les noms de colonnes) telle quelle.', { max: MAX_ROWS })}</p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900" aria-labelledby="import-file">
            <h3 id="import-file" className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">{t('Votre fichier')}</h3>
            <div
              onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(event) => { event.preventDefault(); setDragActive(false); const file = event.dataTransfer.files?.[0]; if (file) void handleFile(file); }}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition ${dragActive ? 'border-violet-300 bg-violet-50/50 dark:bg-violet-500/10' : 'border-slate-200 dark:border-slate-800'}`}
            >
              <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && void handleFile(e.target.files[0])} />
              <FileText size={28} aria-hidden className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">{fileName || t('Glissez un fichier CSV ici')}</p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t('ou')}</p>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="mx-auto mt-3 flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"><Upload size={15} aria-hidden />{t('Choisir un fichier')}</button>
            </div>
            {encoding && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{encoding}</p>}
            {fileProblem && <p role="alert" className="mt-4 flex items-start gap-1.5 text-sm text-rose-600"><AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />{fileProblem}</p>}
            {error && <p role="alert" className="mt-4 flex items-start gap-1.5 text-sm text-rose-600"><AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />{error}</p>}
            <button type="button" onClick={() => void analyse()} disabled={!csvText || busy} className="mt-6 w-full rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{busy ? t('Analyse en cours…') : t('Analyser le fichier')}</button>
          </section>
        </>
      )}

      {step === 'preview' && preview && <PreviewStep preview={preview} showAll={showAll} onShowAll={() => setShowAll(true)} busy={busy} error={error} onBack={reset} onConfirm={() => void confirm()} />}

      {step === 'result' && result && (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900" aria-label={t('Résultat de l’import')}>
          <div className="flex items-start gap-3">
            {result.result.counts.invalid === 0 ? <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> : <AlertTriangle size={22} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />}
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{result.result.counts.invalid === 0 ? t('Import terminé') : t('Import terminé, avec des lignes refusées')}</p>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{summaryWords(result.result.counts, t)}.</p>
              {result.result.courseAssignments > 0 && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{preview?.invitations.canSendEmail ? t('{count, plural, one {# formation obligatoire assignée} other {# formations obligatoires assignées}} — les invitations sont parties par e-mail.', { count: result.result.courseAssignments }) : t('{count, plural, one {# formation obligatoire assignée} other {# formations obligatoires assignées}}.', { count: result.result.courseAssignments })}</p>}
              {result.result.toComplete > 0 && <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">{t('{count, plural, one {# fiche est} other {# fiches sont}} à compléter (prénom ou nom manquant).', { count: result.result.toComplete })}</p>}
            </div>
          </div>
          <RowsTable rows={notableRows(result.result.rows)} showAll onShowAll={() => {}} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => download('rapport-import-employes.csv', buildImportReport(result.result.rows))} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"><Download size={15} aria-hidden />{t('Télécharger le rapport')}</button>
            <Link href="/employees?segment=arrived" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Voir les personnes importées')}</Link>
            {result.result.toComplete > 0 && <Link href="/employees?segment=incomplete" className="inline-flex min-h-10 items-center rounded-xl border border-amber-200 px-4 text-sm font-semibold text-amber-800 hover:bg-amber-50 dark:border-amber-500/40 dark:text-amber-300">{t('Compléter les fiches')}</Link>}
            <button type="button" onClick={reset} className="inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800">{t('Importer un autre fichier')}</button>
          </div>
        </section>
      )}
    </div>
  );
}

function PreviewStep({ preview, showAll, onShowAll, busy, error, onBack, onConfirm }: { preview: Preview; showAll: boolean; onShowAll: () => void; busy: boolean; error: string; onBack: () => void; onConfirm: () => void }) {
  const t = useT();
  const { counts, invitations, seats } = preview;
  const nothingToDo = counts.create + counts.restore + counts.update === 0;
  const blocked = !seats.fits;
  const cards: Array<{ n: number; label: string; tone: keyof typeof TONES }> = [
    { n: counts.create, label: t('Nouveaux'), tone: 'create' }, { n: counts.restore, label: t('Restaurés'), tone: 'restore' }, { n: counts.update, label: t('Mis à jour'), tone: 'update' },
    { n: counts.skip, label: t('Ignorés'), tone: 'skip' }, { n: counts.invalid, label: t('Refusés'), tone: 'invalid' },
  ];
  return (
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900" aria-label={t('Aperçu de l’import')}>
      <p className="text-sm text-slate-700 dark:text-slate-200"><strong className="font-semibold">{t('{count, plural, one {# ligne lue} other {# lignes lues}}', { count: preview.fileRows })}</strong> {t('dans le fichier : {summary}.', { summary: summaryWords(counts, t) })}</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {cards.map((c) => (
          <li key={c.label} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-800">
            <p className="text-xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{c.n}</p>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">{c.label}</p>
          </li>
        ))}
      </ul>

      <div className="space-y-2 text-sm">
        <p className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-4 py-3 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><Mail size={16} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-300" />
          <span>
            {invitations.courses.length === 0 ? <><strong className="font-semibold">{t('Aucun e-mail ne partira.')}</strong> {t('Aucune formation obligatoire n’est configurée pour l’arrivée.')}</>
              : invitations.assignments === 0 ? <><strong className="font-semibold">{t('Aucune invitation ne partira')}</strong>{t(' : personne de nouveau à qui assigner {courses}.', { courses: t('{count, plural, one {la formation obligatoire} other {les formations obligatoires}}', { count: invitations.courses.length }) })}</>
              : invitations.canSendEmail ? <><strong className="font-semibold">{t('{count, plural, one {# invitation partira par e-mail} other {# invitations partiront par e-mail}}', { count: invitations.emails })}</strong> {t('dès la confirmation ({people} × {titles}).', { people: t('{count, plural, one {# personne} other {# personnes}}', { count: counts.create + counts.restore }), titles: invitations.courses.map((c) => t('« {title} »', { title: c.title })).join(', ') })}</>
              : <><strong className="font-semibold">{t('{count, plural, one {# formation sera assignée} other {# formations seront assignées}}', { count: invitations.assignments })}</strong> {t('({titles}), mais aucun serveur d’envoi n’est configuré : aucun e-mail ne partira.', { titles: invitations.courses.map((c) => t('« {title} »', { title: c.title })).join(', ') })} <Link href="/settings/smtp" className="font-semibold underline">{t('Configurer l’envoi')}</Link></>}
          </span>
        </p>
        <p className={`rounded-xl px-4 py-3 ${blocked ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-200' : 'bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
          {seats.limit === null ? <>{t('Votre abonnement ne limite pas le nombre de collaborateurs. Après l’import :')} <strong className="font-semibold">{seats.afterImport}</strong> {t('actifs.')}</>
            : blocked ? <><strong className="font-semibold">{t('Import impossible : le plafond de votre abonnement est dépassé.')}</strong> {t('Il couvre {limit} collaborateurs, vous en comptez {billable} et ce fichier en ajoute {adding}. Augmentez l’effectif de votre abonnement ou retirez des lignes.', { limit: seats.limit, billable: seats.billable, adding: seats.adding })}</>
            : <>{t('Abonnement : {billable} collaborateurs actifs sur {limit}. Après l’import :', { billable: seats.billable, limit: seats.limit })} <strong className="font-semibold">{t('{after} sur {limit}', { after: seats.afterImport, limit: seats.limit })}</strong>.</>}
        </p>
        {counts.toComplete > 0 && <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{t('{count, plural, one {# nouvelle fiche sera} other {# nouvelles fiches seront}} « à compléter » (prénom ou nom manquant, remplacé par « — » en attendant).', { count: counts.toComplete })}</p>}
      </div>

      <RowsTable rows={showAll ? preview.rows : notableRows(preview.rows)} showAll={showAll} onShowAll={onShowAll} totalRows={preview.rows.length} />
      {error && <p role="alert" className="flex items-start gap-1.5 text-sm text-rose-600"><AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />{error}</p>}
      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onBack} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800">{t('Choisir un autre fichier')}</button>
          <button type="button" onClick={() => download('apercu-import-employes.csv', buildImportReport(preview.rows))} className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800"><Download size={14} aria-hidden />{t('Télécharger l’aperçu')}</button>
        </div>
        <button type="button" onClick={onConfirm} disabled={busy || nothingToDo || blocked} className="min-h-10 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40">{busy ? t('Import en cours…') : nothingToDo ? t('Rien à importer') : t('{count, plural, one {Confirmer l’import de # personne} other {Confirmer l’import de # personnes}}', { count: counts.create + counts.restore + counts.update })}</button>
      </div>
    </section>
  );
}

function RowsTable({ rows, showAll, onShowAll, totalRows }: { rows: ImportRow[]; showAll: boolean; onShowAll: () => void; totalRows?: number }) {
  const t = useT();
  if (rows.length === 0) return null;
  const visible = rows.slice(0, 50);
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{showAll ? t('Toutes les lignes') : t('Lignes à regarder')}</p>
      <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{t('Détail ligne par ligne')}</caption>
          <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><tr><th scope="col" className="px-3 py-2 font-semibold">{t('Ligne')}</th><th scope="col" className="px-3 py-2 font-semibold">{t('Résultat')}</th><th scope="col" className="px-3 py-2 font-semibold">{t('Détail')}</th></tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((r) => (
              <tr key={`${r.row}-${r.action}`} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-500 dark:text-slate-400">{r.row}</td>
                <td className="px-3 py-2"><ToneChip tone={TONES[r.action]}>{t(ACTION_LABELS[r.action])}</ToneChip></td>
                <td className="px-3 py-2 text-slate-700 dark:text-slate-200"><span className="break-words">{r.email && <span className="font-medium">{r.email} — </span>}{r.message}</span>{r.warnings.map((w) => <span key={w} className="mt-0.5 block text-amber-800 dark:text-amber-300">{w}</span>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
        {rows.length > visible.length ? `${t('{shown} premières lignes sur {total} — le fichier téléchargeable les contient toutes.', { shown: visible.length, total: rows.length })} ` : ''}
        {!showAll && totalRows !== undefined && totalRows > rows.length && <button type="button" onClick={onShowAll} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('Voir toutes les lignes ({count})', { count: totalRows })}</button>}
      </p>
    </div>
  );
}
