'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, Info, Minus, Plus, RefreshCw, RotateCcw, UserCheck, XCircle } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { explainRow, isDuplicate, paginate, rowStatus, type RowStory, type RowTone } from '../../../lib/employee-import-flow';
import type { ImportRow } from '../../../lib/employee-import-report';

const TONE_TEXT: Record<RowTone, string> = {
  ok: 'text-emerald-800 dark:text-emerald-300',
  info: 'text-sky-800 dark:text-sky-300',
  muted: 'text-slate-600 dark:text-slate-400',
  warn: 'text-amber-900 dark:text-amber-300',
  error: 'text-rose-800 dark:text-rose-300',
};
const TONE_ICON: Record<RowTone, string> = {
  ok: 'text-emerald-600 dark:text-emerald-400',
  info: 'text-sky-600 dark:text-sky-400',
  muted: 'text-slate-500 dark:text-slate-400',
  warn: 'text-amber-600 dark:text-amber-400',
  error: 'text-rose-600 dark:text-rose-400',
};

function statusIcon(row: ImportRow, className: string) {
  const props = { size: 14, 'aria-hidden': true as const, className };
  if (row.action === 'invalid') return <XCircle {...props} />;
  if (isDuplicate(row)) return <Copy {...props} />;
  if (row.action === 'skip') return <UserCheck {...props} />;
  if (row.action === 'update') return <RefreshCw {...props} />;
  if (row.action === 'restore') return <RotateCcw {...props} />;
  return <Plus {...props} />;
}

/** One word and one icon for the state of a line: never colour alone. A line imported with a point to check carries a second, amber mark. */
export function StatusMark({ row, stories }: { row: ImportRow; stories: RowStory[] }) {
  const t = useT();
  const status = rowStatus(row, t);
  const check = row.action !== 'invalid' && !isDuplicate(row) && stories.some((story) => story.tone === 'warn');
  return (
    <span className="flex flex-col items-start gap-1">
      <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${TONE_TEXT[status.tone]}`}>{statusIcon(row, TONE_ICON[status.tone])}{status.label}</span>
      {check && <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${TONE_TEXT.warn}`}><AlertTriangle size={12} aria-hidden className={TONE_ICON.warn} />{t('À vérifier')}</span>}
    </span>
  );
}

const STORY_ICON = { ok: Plus, info: Info, muted: Minus, warn: AlertTriangle, error: XCircle } as const;

/** What a line means and what to correct, in plain words. Only for lines that have something to say. */
export function Stories({ stories }: { stories: RowStory[] }) {
  const t = useT();
  if (stories.length === 0) return null;
  return (
    <ul className="space-y-2">
      {stories.map((story, index) => {
        const Icon = STORY_ICON[story.tone];
        return (
          <li key={index} className="flex gap-2.5 text-[13px] leading-5">
            <Icon size={15} aria-hidden className={`mt-0.5 shrink-0 ${TONE_ICON[story.tone]}`} />
            <span className="min-w-0 text-slate-700 dark:text-slate-300">
              {story.text}
              {story.fix && <span className="mt-0.5 block text-slate-600 dark:text-slate-400"><span className="font-semibold text-slate-800 dark:text-slate-200">{t('À faire :')}</span> {story.fix}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const Cell = ({ children }: { children: React.ReactNode }) => (children ? <>{children}</> : <span aria-hidden className="text-slate-400">—</span>);

function EmailCell({ row }: { row: ImportRow }) {
  const t = useT();
  return row.email ? <span className="break-all font-medium text-slate-950 dark:text-slate-100">{row.email}</span> : <span className="italic text-slate-500 dark:text-slate-400">{t('Adresse absente')}</span>;
}

/**
 * The lines of the preview (or of the result), as a table from `xl` and as cards below. 25 per page, so a file of 2 000 lines stays light; the page
 * resets when the view changes (the parent changes `key`). `people`: the table has the file's own names, department and groups (the preview does).
 */
export function ImportRows({ rows, people = true, size = 25, emptyText }: { rows: ImportRow[]; people?: boolean; size?: number; emptyText: string }) {
  const t = useT();
  const [page, setPage] = useState(1);
  const view = paginate(rows, page, size);
  const stories = view.items.map((row) => explainRow(row, t));

  if (rows.length === 0) return <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600 dark:border-slate-600 dark:text-slate-400">{emptyText}</p>;

  return (
    <div>
      {people && (
        <table className="hidden w-full text-left text-sm xl:table">
          <caption className="sr-only">{t('Lignes du fichier, une par personne')}</caption>
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-400">
              <th scope="col" className="w-14 py-2.5 pr-3">{t('Ligne')}</th>
              <th scope="col" className="w-36 py-2.5 pr-3">{t('État')}</th>
              <th scope="col" className="py-2.5 pr-3">{t('E-mail')}</th>
              <th scope="col" className="py-2.5 pr-3">{t('Prénom')}</th>
              <th scope="col" className="py-2.5 pr-3">{t('Nom')}</th>
              <th scope="col" className="py-2.5 pr-3">{t('Département')}</th>
              <th scope="col" className="py-2.5">{t('Groupes')}</th>
            </tr>
          </thead>
          {view.items.map((row, index) => (
            <tbody key={`${row.row}-${row.email}`} className="border-b border-slate-100 align-top last:border-0 dark:border-slate-800">
              <tr>
                <td className="py-3 pr-3 tabular-nums text-slate-600 dark:text-slate-400">{row.row}</td>
                <td className="py-3 pr-3"><StatusMark row={row} stories={stories[index]} /></td>
                <td className="py-3 pr-3"><EmailCell row={row} /></td>
                <td className="py-3 pr-3 text-slate-800 dark:text-slate-200"><Cell>{row.person?.firstName}</Cell></td>
                <td className="py-3 pr-3 text-slate-800 dark:text-slate-200"><Cell>{row.person?.lastName}</Cell></td>
                <td className="py-3 pr-3 text-slate-800 dark:text-slate-200"><Cell>{row.person?.department}</Cell></td>
                <td className="py-3 text-slate-800 dark:text-slate-200"><Cell>{row.person?.groups.join(', ')}</Cell></td>
              </tr>
              {stories[index].length > 0 && <tr><td /><td colSpan={6} className="pb-3.5 pr-3"><Stories stories={stories[index]} /></td></tr>}
            </tbody>
          ))}
        </table>
      )}

      <ul className={`divide-y divide-slate-100 dark:divide-slate-800 ${people ? 'xl:hidden' : ''}`}>
        {view.items.map((row, index) => (
          <li key={`${row.row}-${row.email}`} className="py-4">
            <div className="flex items-start justify-between gap-3">
              <StatusMark row={row} stories={stories[index]} />
              <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{t('Ligne {row}', { row: row.row })}</span>
            </div>
            <p className="mt-2 text-sm"><EmailCell row={row} /></p>
            {row.person && (row.person.firstName || row.person.lastName || row.person.department || row.person.groups.length > 0) && (
              <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-400">{[`${row.person.firstName} ${row.person.lastName}`.trim(), row.person.department, row.person.groups.join(', ')].filter(Boolean).join(' · ')}</p>
            )}
            {stories[index].length > 0 && <div className="mt-2.5"><Stories stories={stories[index]} /></div>}
          </li>
        ))}
      </ul>

      {view.pages > 1 && (
        <nav aria-label={t('Pages de la liste')} className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
          <p role="status" className="text-[13px] text-slate-600 dark:text-slate-400">{t('Lignes {from} à {to} sur {total}', { from: view.from, to: view.to, total: view.total })}</p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPage(view.page - 1)} disabled={view.page === 1} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"><ChevronLeft size={15} aria-hidden />{t('Précédent')}</button>
            <span className="text-[13px] tabular-nums text-slate-600 dark:text-slate-400">{view.page} / {view.pages}</span>
            <button type="button" onClick={() => setPage(view.page + 1)} disabled={view.page === view.pages} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">{t('Suivant')}<ChevronRight size={15} aria-hidden /></button>
          </div>
        </nav>
      )}
    </div>
  );
}
