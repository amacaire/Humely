'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Ban, Check, CheckCircle2, Download, FileText, Info, Loader2, Mail, Minus, Search, ShieldCheck, UserCheck, UserPlus, X } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { countRows, formatBytes, isDuplicate, previewVerdict, rowMatches, searchRows, type RowFilter } from '../../../lib/employee-import-flow';
import type { ImportCounts, ImportRow } from '../../../lib/employee-import-report';
import { ImportRows } from './ImportRows';
import type { SelectedFile } from './ImportDropzone';

export type Preview = {
  fileRows: number;
  maxRows: number;
  columns: { email: boolean; firstName: boolean; lastName: boolean; department: boolean; groups: boolean };
  /** Absent from an older API. */
  ignoredColumns?: string[];
  delimiter?: ',' | ';';
  counts: ImportCounts & { people: number; toComplete: number };
  invitations: { courses: Array<{ id: string; title: string }>; assignments: number; emails: number; canSendEmail: boolean };
  seats: { billable: number; limit: number | null; adding: number; afterImport: number; fits: boolean };
  rows: ImportRow[];
};

const VERDICT_STYLE = {
  ready: { box: 'bg-emerald-50 dark:bg-emerald-500/10', icon: CheckCircle2, color: 'text-emerald-700 dark:text-emerald-300' },
  attention: { box: 'bg-amber-50 dark:bg-amber-500/10', icon: AlertTriangle, color: 'text-amber-800 dark:text-amber-300' },
  empty: { box: 'bg-slate-100 dark:bg-slate-800', icon: Info, color: 'text-slate-700 dark:text-slate-300' },
  blocked: { box: 'bg-rose-50 dark:bg-rose-500/10', icon: Ban, color: 'text-rose-700 dark:text-rose-300' },
} as const;

const COLUMN_NAMES = [['email', 'email'], ['firstName', 'first_name'], ['lastName', 'last_name'], ['department', 'department'], ['groups', 'groups']] as const;

/** The proportion of each kind of line, as one thin bar. Decorative (the numbers beside it say it all); the priority order makes the kinds exclusive. */
function Distribution({ rows }: { rows: ImportRow[] }) {
  const total = rows.length || 1;
  const kinds = [
    { n: rows.filter((r) => r.action === 'invalid').length, bar: 'bg-rose-500' },
    { n: rows.filter(isDuplicate).length, bar: 'bg-amber-400' },
    { n: rows.filter((r) => r.action === 'update' || (r.action === 'skip' && !isDuplicate(r))).length, bar: 'bg-slate-400' },
    { n: rows.filter((r) => r.action === 'create' || r.action === 'restore').length, bar: 'bg-emerald-500' },
  ];
  return (
    <div aria-hidden className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
      {kinds.filter((k) => k.n > 0).reverse().map((k) => <span key={k.bar} className={`${k.bar} first:rounded-l-full last:rounded-r-full`} style={{ width: `${(k.n / total) * 100}%` }} />)}
    </div>
  );
}

function RecapLine({ icon: Icon, tone = 'text-slate-500 dark:text-slate-400', children }: { icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>; tone?: string; children: React.ReactNode }) {
  return <li className="flex gap-3 text-sm leading-6 text-slate-700 dark:text-slate-300"><Icon size={17} aria-hidden className={`mt-1 shrink-0 ${tone}`} /><span className="min-w-0">{children}</span></li>;
}

/**
 * The step where the person decides. In reading order: what the file is and whether it can go (one sentence), what the system understood of it (the
 * columns), what will happen on confirmation (and what will not), the lines themselves — filtered, searched, paged — and the confirmation, always in
 * reach. Every number is the API's; a line is only ever called « ready » because the API classified it so.
 */
export function ImportPreview({ preview, file, busy, error, onChangeFile, onConfirm, onDownload }: { preview: Preview; file: SelectedFile | null; busy: boolean; error: string; onChangeFile: () => void; onConfirm: () => void; onDownload: () => void }) {
  const t = useT();
  const { counts, invitations, seats } = preview;
  const rowCounts = useMemo(() => countRows(preview.rows), [preview.rows]);
  const verdict = previewVerdict({ counts, seats, warnings: rowCounts.warnings }, t);
  const style = VERDICT_STYLE[verdict.tone];
  const VerdictIcon = style.icon;
  const [filter, setFilter] = useState<RowFilter>(rowCounts.errors > 0 ? 'errors' : rowCounts.warnings > 0 ? 'warnings' : 'all');
  const [query, setQuery] = useState('');
  const visible = useMemo(() => searchRows(preview.rows.filter((row) => rowMatches(row, filter)), query), [preview.rows, filter, query]);

  const importable = counts.create + counts.restore + counts.update;
  const nothingToDo = importable === 0;
  const blocked = !seats.fits;
  // People outside the groups the member manages are skipped too, for another reason: said apart (OUT_OF_SCOPE, audit of 2026-12-10).
  const outOfScope = preview.rows.filter((row) => row.code === 'OUT_OF_SCOPE').length;
  const unchanged = preview.rows.filter((row) => row.action === 'skip' && !isDuplicate(row) && row.code !== 'OUT_OF_SCOPE').length;
  const notImported = counts.invalid + preview.rows.filter(isDuplicate).length;
  const courseTitles = invitations.courses.map((course) => t('« {title} »', { title: course.title })).join(', ');

  const filters: Array<{ id: RowFilter; label: string; dot: string }> = [
    { id: 'all', label: t('Toutes'), dot: 'bg-slate-400' },
    { id: 'new', label: t('À ajouter'), dot: 'bg-emerald-500' },
    { id: 'existing', label: t('Déjà présents'), dot: 'bg-slate-500' },
    { id: 'warnings', label: t('À vérifier'), dot: 'bg-amber-500' },
    { id: 'errors', label: t('Erreurs'), dot: 'bg-rose-500' },
  ];
  const emptyText: Record<RowFilter, string> = {
    all: t('Aucune ligne.'), new: t('Personne à ajouter dans ce fichier.'), existing: t('Personne dans ce fichier n’est déjà présent dans Humely.'),
    warnings: t('Aucun point à vérifier dans ce fichier.'), errors: t('Aucune erreur dans ce fichier.'),
  };

  return (
    <div className="space-y-8 pb-36 sm:pb-24" aria-busy={busy}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm text-slate-700 dark:text-slate-300">
        <p className="flex min-w-0 items-center gap-2"><FileText size={16} aria-hidden className="shrink-0 text-slate-500" /><span className="truncate font-semibold text-slate-950 dark:text-slate-100">{file?.name ?? t('Votre fichier')}</span><span className="shrink-0 text-slate-600 dark:text-slate-400">· {t('{count, plural, one {# ligne lue} other {# lignes lues}}', { count: preview.fileRows })}{file ? ` · ${formatBytes(file.size)}` : ''}</span></p>
        <button type="button" onClick={onChangeFile} disabled={busy} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:text-violet-300"><ArrowLeft size={14} aria-hidden />{t('Choisir un autre fichier')}</button>
      </div>

      <section aria-label={t('Verdict')} className={`flex gap-4 rounded-2xl p-5 sm:p-6 ${style.box}`}>
        <VerdictIcon size={24} aria-hidden className={`mt-0.5 shrink-0 ${style.color}`} />
        <div className="min-w-0">
          <h3 className={`text-lg font-semibold tracking-tight ${style.color}`}>{verdict.title}</h3>
          <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">{verdict.text}</p>
        </div>
      </section>

      <section aria-labelledby="import-understood">
        <h3 id="import-understood" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Ce que Humely a compris de votre fichier')}</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {COLUMN_NAMES.map(([key, name]) => {
            const found = preview.columns[key];
            return (
              <li key={key} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] ${found ? 'border-slate-300 bg-white text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100' : 'border-dashed border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400'}`}>
                {found ? <Check size={13} strokeWidth={3} aria-hidden className="text-emerald-600 dark:text-emerald-400" /> : <Minus size={13} aria-hidden />}
                <code className="font-mono">{name}</code>
                <span className="sr-only">{found ? t('colonne lue') : t('colonne absente')}</span>
              </li>
            );
          })}
          {(preview.ignoredColumns ?? []).map((name) => (
            <li key={name} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-amber-400 px-3 py-1 text-[13px] text-amber-900 dark:border-amber-500/60 dark:text-amber-300"><AlertTriangle size={13} aria-hidden /><code className="font-mono">{name}</code><span>{t('ignorée')}</span></li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400">
          {preview.delimiter ? t('Séparateur détecté : {separator}.', { separator: preview.delimiter === ';' ? t('point-virgule') : t('virgule') }) + ' ' : ''}
          {(preview.ignoredColumns ?? []).length > 0 ? t('Les colonnes inconnues ne sont pas lues. Si l’une d’elles devait l’être, vérifiez son nom : il doit être identique à celui du modèle.') : ''}
        </p>
      </section>

      <section aria-labelledby="import-recap">
        <h3 id="import-recap" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Ce qui se passera si vous confirmez')}</h3>
        <ul className="mt-3 space-y-2.5">
          {counts.create > 0 && <RecapLine icon={UserPlus} tone="text-emerald-600 dark:text-emerald-400"><strong className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# nouvelle personne sera ajoutée} other {# nouvelles personnes seront ajoutées}}', { count: counts.create })}</strong> {t('à Humely.')}</RecapLine>}
          {counts.restore > 0 && <RecapLine icon={UserPlus} tone="text-sky-600 dark:text-sky-400">{t('{count, plural, one {# ancien employé sera réactivé avec son historique.} other {# anciens employés seront réactivés avec leur historique.}}', { count: counts.restore })}</RecapLine>}
          {counts.update > 0 && <RecapLine icon={UserCheck} tone="text-sky-600 dark:text-sky-400">{t('{count, plural, one {# personne déjà présente verra son département ou ses groupes mis à jour.} other {# personnes déjà présentes verront leur département ou leurs groupes mis à jour.}}', { count: counts.update })} {t('Leurs autres informations ne changent pas.')}</RecapLine>}
          {unchanged > 0 && <RecapLine icon={UserCheck}>{t('{count, plural, one {# personne déjà présente ne change pas.} other {# personnes déjà présentes ne changent pas.}}', { count: unchanged })}</RecapLine>}
          {outOfScope > 0 && <RecapLine icon={UserCheck}>{t('{count, plural, one {# personne en dehors de vos groupes est ignorée : rien ne change pour elle.} other {# personnes en dehors de vos groupes sont ignorées : rien ne change pour elles.}}', { count: outOfScope })}</RecapLine>}
          {notImported > 0 && <RecapLine icon={AlertTriangle} tone="text-amber-600 dark:text-amber-400"><strong className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# ligne ne sera pas importée} other {# lignes ne seront pas importées}}', { count: notImported })}</strong> {t('(erreurs et doublons, détaillés plus bas).')}</RecapLine>}
          <RecapLine icon={Mail} tone="text-violet-600 dark:text-violet-300">
            {invitations.courses.length === 0 ? <><strong className="font-semibold">{t('Aucun e-mail ne partira.')}</strong> {t('Aucune formation obligatoire n’est configurée pour l’arrivée.')}</>
              : invitations.assignments === 0 ? <><strong className="font-semibold">{t('Aucune invitation ne partira')}</strong>{t(' : personne de nouveau à qui assigner {courses}.', { courses: t('{count, plural, one {la formation obligatoire} other {les formations obligatoires}}', { count: invitations.courses.length }) })}</>
              : invitations.canSendEmail ? <><strong className="font-semibold">{t('{count, plural, one {# invitation partira par e-mail} other {# invitations partiront par e-mail}}', { count: invitations.emails })}</strong> {t('dès la confirmation ({people} × {titles}).', { people: t('{count, plural, one {# personne} other {# personnes}}', { count: counts.create + counts.restore }), titles: courseTitles })}</>
              : <><strong className="font-semibold">{t('{count, plural, one {# formation sera assignée} other {# formations seront assignées}}', { count: invitations.assignments })}</strong> {t('({titles}), mais aucun serveur d’envoi n’est configuré : aucun e-mail ne partira.', { titles: courseTitles })} <Link href="/settings/smtp" className="font-semibold underline">{t('Configurer l’envoi')}</Link></>}
          </RecapLine>
          <RecapLine icon={blocked ? Ban : UserCheck} tone={blocked ? 'text-rose-600 dark:text-rose-400' : undefined}>
            {seats.limit === null ? <>{t('Votre abonnement ne limite pas le nombre de collaborateurs. Après l’import :')} <strong className="font-semibold">{seats.afterImport}</strong> {t('actifs.')}</>
              : blocked ? <span className="text-rose-800 dark:text-rose-200"><strong className="font-semibold">{t('Import impossible : le plafond de votre abonnement est dépassé.')}</strong> {t('Il couvre {limit} collaborateurs, vous en comptez {billable} et ce fichier en ajoute {adding}. Augmentez l’effectif de votre abonnement ou retirez des lignes.', { limit: seats.limit, billable: seats.billable, adding: seats.adding })}</span>
              : <>{t('Abonnement : {billable} collaborateurs actifs sur {limit}. Après l’import :', { billable: seats.billable, limit: seats.limit })} <strong className="font-semibold">{t('{after} sur {limit}', { after: seats.afterImport, limit: seats.limit })}</strong>.</>}
          </RecapLine>
          {counts.toComplete > 0 && <RecapLine icon={Info} tone="text-amber-600 dark:text-amber-400">{t('{count, plural, one {# nouvelle fiche sera} other {# nouvelles fiches seront}} « à compléter » (prénom ou nom manquant, remplacé par « — » en attendant).', { count: counts.toComplete })}</RecapLine>}
          <RecapLine icon={ShieldCheck} tone="text-violet-600 dark:text-violet-300">{t('Personne n’est supprimé ni remplacé, et rien n’est enregistré avant votre confirmation.')}</RecapLine>
        </ul>
      </section>

      <section aria-labelledby="import-lines" className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="import-lines" className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Les lignes de votre fichier')}</h3>
            <button type="button" onClick={onDownload} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:bg-slate-800"><Download size={14} aria-hidden />{t('Télécharger le détail')}</button>
          </div>
          <Distribution rows={preview.rows} />
          <div role="group" aria-label={t('Filtrer les lignes')} className="flex flex-wrap gap-2">
            {filters.map(({ id, label, dot }) => (
              <button key={id} type="button" aria-pressed={filter === id} disabled={rowCounts[id] === 0 && filter !== id} onClick={() => setFilter(id)} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-45 motion-reduce:transition-none ${filter === id ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />{label}<span className="tabular-nums opacity-80">{rowCounts[id]}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t('Rechercher dans les lignes')} placeholder={t('Rechercher une adresse, un nom, un groupe, un numéro de ligne')} className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-950 outline-none placeholder:text-slate-500 focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" />
            {query && <button type="button" onClick={() => setQuery('')} aria-label={t('Effacer la recherche')} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-800"><X size={15} aria-hidden /></button>}
          </div>
          <p role="status" className="sr-only">{t('{count, plural, one {# ligne affichée} other {# lignes affichées}}', { count: visible.length })}</p>
        </div>
        <div className="border-t border-slate-200 px-4 pb-2 sm:px-5 dark:border-slate-700">
          <ImportRows key={`${filter}|${query}`} rows={visible} emptyText={query ? t('Aucune ligne ne correspond à cette recherche.') : emptyText[filter]} />
        </div>
      </section>

      {error && (
        <div role="alert" className="flex gap-3 rounded-2xl bg-rose-50 p-4 text-sm leading-6 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200"><AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0" /><p className="min-w-0"><strong className="font-semibold">{t('L’import n’a pas abouti.')}</strong> {error}</p></div>
      )}

      <div className="sticky bottom-3 z-[45] flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200 bg-white/95 p-3 pl-5 shadow-lg shadow-slate-900/5 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300">{busy ? t('Import en cours : ne fermez pas cette page.') : blocked ? t('Import impossible : plafond d’abonnement dépassé.') : nothingToDo ? t('Il n’y a rien à importer dans ce fichier.') : <><strong className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# personne} other {# personnes}}', { count: importable })}</strong> {t('seront importées ou mises à jour.')}</>}</p>
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <button type="button" onClick={onChangeFile} disabled={busy} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 max-sm:flex-none dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">{t('Retour')}</button>
          <button type="button" onClick={onConfirm} disabled={busy || nothingToDo || blocked} className="inline-flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-center sm:whitespace-nowrap text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900 dark:disabled:bg-slate-700 dark:disabled:text-slate-400 max-sm:flex-1">
            {busy ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden />{t('Import en cours…')}</> : blocked ? t('Import impossible') : nothingToDo ? t('Rien à importer') : t('{count, plural, one {Confirmer l’import de # personne} other {Confirmer l’import de # personnes}}', { count: importable })}
          </button>
        </div>
      </div>
    </div>
  );
}
