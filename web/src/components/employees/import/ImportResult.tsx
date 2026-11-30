'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Download, Mail, RotateCcw, XCircle } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { isDuplicate, resultVerdict, rowMatches } from '../../../lib/employee-import-flow';
import type { ImportCounts, ImportRow } from '../../../lib/employee-import-report';
import { ImportRows } from './ImportRows';

export type ImportResultData = { id: string; status: string; result: { counts: ImportCounts; toComplete: number; courseAssignments: number; rows: ImportRow[] } };

const STYLE = {
  success: { icon: CheckCircle2, box: 'bg-emerald-50 dark:bg-emerald-500/10', color: 'text-emerald-700 dark:text-emerald-300' },
  attention: { icon: AlertTriangle, box: 'bg-amber-50 dark:bg-amber-500/10', color: 'text-amber-800 dark:text-amber-300' },
  partial: { icon: AlertTriangle, box: 'bg-amber-50 dark:bg-amber-500/10', color: 'text-amber-800 dark:text-amber-300' },
  failed: { icon: XCircle, box: 'bg-rose-50 dark:bg-rose-500/10', color: 'text-rose-700 dark:text-rose-300' },
} as const;

/**
 * What the import really did, from the job the API returned (never from the preview): one sentence for the outcome (complete, with points to check,
 * partial, nothing imported), the numbers, then only the lines that need a look, each with what to correct, and where to go next.
 */
export function ImportResult({ job, canSendEmail, onDownload, onAgain }: { job: ImportResultData; canSendEmail: boolean; onDownload: () => void; onAgain: () => void }) {
  const t = useT();
  const { counts, toComplete, courseAssignments, rows } = job.result;
  const attention = rows.filter((row) => rowMatches(row, 'errors') || rowMatches(row, 'warnings'));
  const verdict = resultVerdict({ status: job.status, counts, toComplete, warnings: attention.filter((row) => row.action !== 'invalid' && !isDuplicate(row)).length }, t);
  const style = STYLE[verdict.tone];
  const Icon = style.icon;
  const added = counts.create + counts.restore;
  const alreadyThere = rows.filter((row) => row.action === 'skip' && !isDuplicate(row)).length;

  const figures: Array<{ n: number; label: string; show: boolean }> = [
    { n: counts.create, label: t('{count, plural, one {Personne ajoutée} other {Personnes ajoutées}}', { count: counts.create }), show: true },
    { n: counts.restore, label: t('{count, plural, one {Ancien employé restauré} other {Anciens employés restaurés}}', { count: counts.restore }), show: counts.restore > 0 },
    { n: counts.update, label: t('{count, plural, one {Personne déjà présente mise à jour} other {Personnes déjà présentes mises à jour}}', { count: counts.update }), show: counts.update > 0 },
    { n: alreadyThere, label: t('{count, plural, one {Personne déjà présente, inchangée} other {Personnes déjà présentes, inchangées}}', { count: alreadyThere }), show: alreadyThere > 0 },
    { n: counts.skip - alreadyThere, label: t('{count, plural, one {Doublon ignoré} other {Doublons ignorés}}', { count: counts.skip - alreadyThere }), show: counts.skip - alreadyThere > 0 },
    { n: counts.invalid, label: t('{count, plural, one {Ligne refusée} other {Lignes refusées}}', { count: counts.invalid }), show: true },
  ];

  return (
    <div className="space-y-8">
      <section aria-label={t('Résultat de l’import')} className={`pt-fade flex gap-4 rounded-2xl p-5 sm:p-6 ${style.box}`} role={verdict.tone === 'failed' ? 'alert' : 'status'}>
        <Icon size={28} aria-hidden className={`mt-0.5 shrink-0 ${style.color}`} />
        <div className="min-w-0">
          <h3 className={`text-xl font-semibold tracking-tight ${style.color}`}>{verdict.title}</h3>
          <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">{verdict.text}</p>
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-slate-200 py-6 sm:grid-cols-3 lg:grid-cols-4 dark:border-slate-700">
        {figures.filter((figure) => figure.show).map((figure) => (
          <div key={figure.label}>
            <dd className={`text-3xl font-semibold tabular-nums tracking-tight ${figure.n === 0 ? 'text-slate-400 dark:text-slate-500' : 'text-slate-950 dark:text-slate-100'}`}>{figure.n}</dd>
            <dt className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{figure.label}</dt>
          </div>
        ))}
      </dl>

      {(courseAssignments > 0 || toComplete > 0) && (
        <ul className="space-y-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
          {courseAssignments > 0 && <li className="flex gap-2.5"><Mail size={16} aria-hidden className="mt-1 shrink-0 text-violet-600 dark:text-violet-300" />{canSendEmail ? t('{count, plural, one {# formation obligatoire assignée} other {# formations obligatoires assignées}} — les invitations sont parties par e-mail.', { count: courseAssignments }) : t('{count, plural, one {# formation obligatoire assignée} other {# formations obligatoires assignées}}.', { count: courseAssignments })}</li>}
          {toComplete > 0 && <li className="flex gap-2.5"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0 text-amber-600 dark:text-amber-400" />{t('{count, plural, one {# fiche est} other {# fiches sont}} à compléter (prénom ou nom manquant).', { count: toComplete })}</li>}
        </ul>
      )}

      {attention.length > 0 && (
        <section aria-labelledby="import-review">
          <h3 id="import-review" className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('{count, plural, one {# ligne à revoir} other {# lignes à revoir}}', { count: attention.length })}</h3>
          <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">{t('Les corrections se font dans votre fichier d’origine : importez-le ensuite à nouveau, les personnes déjà ajoutées ne seront pas recréées.')}</p>
          <div className="mt-3 rounded-2xl border border-slate-200 bg-white px-4 pb-2 dark:border-slate-700 dark:bg-slate-900 sm:px-5">
            <ImportRows rows={attention} people={false} emptyText="" />
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {added > 0 && <Link href="/employees?segment=arrived" className="inline-flex min-h-11 items-center rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{t('Voir les personnes importées')}</Link>}
        {added === 0 && <Link href="/employees" className="inline-flex min-h-11 items-center rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{t('Retour aux employés')}</Link>}
        {toComplete > 0 && <Link href="/employees?segment=incomplete" className="inline-flex min-h-11 items-center rounded-xl border border-amber-300 px-5 text-sm font-semibold text-amber-900 outline-none hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-500/50 dark:text-amber-300 dark:hover:bg-amber-500/10">{t('Compléter les fiches')}</Link>}
        <button type="button" onClick={onDownload} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"><Download size={15} aria-hidden />{t('Télécharger le rapport')}</button>
        <button type="button" onClick={onAgain} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-200 dark:hover:bg-slate-800"><RotateCcw size={15} aria-hidden />{t('Importer un autre fichier')}</button>
      </div>
    </div>
  );
}
