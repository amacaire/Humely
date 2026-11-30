"use client";

import Link from 'next/link';
import { AlertCircle, MoreHorizontal, Users } from 'lucide-react';
import { getApiOrigin } from '../../../lib/api';
import { activityWords, dueWords, learningLabel, progressPercent, type LearningSummary } from '../../../lib/employee-learning';
import { displayName } from '../../../lib/employee-list';
import { sourceWords } from '../../../lib/employee-profile';
import { useLocale, useT } from '../../../lib/i18n';
import { DropdownMenu } from '../../ui/DropdownMenu';
import { TONE } from '../EmployeeLearning';
import type { EmployeeDetail } from './types';

type MenuItem = React.ComponentProps<typeof DropdownMenu>['items'][number];

const initials = (e: Pick<EmployeeDetail, 'firstName' | 'lastName' | 'email'>) => (displayName(e).split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2) || '?').toUpperCase();
const date = (iso: string, locale: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Who this is, and where they stand — in one surface that stays above the tabs. Top: identity (name first, then the address and where they work, then
 * since when and which groups) and the one primary action. Bottom: the situation in three notions that are never mixed — the record's status (next to the
 * name), the training (progress, next deadline, last activity) and the simulations (received, clicked). A figure that has no permission behind it is not drawn.
 */
export function ProfileHeader({ employee, summary, simulations, canAssign, onAssign, menu, canResume, onResume, resuming }: {
  employee: EmployeeDetail;
  summary: LearningSummary | null;
  simulations: { received: number; clicked: number } | null;
  canAssign: boolean;
  onAssign: () => void;
  menu: MenuItem[];
  canResume: boolean;
  onResume: () => void;
  resuming: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const paused = employee.status === 'INACTIVE';
  const name = displayName(employee);
  const origin = sourceWords(employee.source, employee.lastSyncedAt, new Date(), t);
  const where = [employee.jobTitle, employee.department, employee.company, employee.orgUnitPath && employee.orgUnitPath !== '/' ? employee.orgUnitPath : null].filter(Boolean) as string[];
  const showStrip = summary !== null || simulations !== null;

  return (
    <section aria-labelledby="employee-name" className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-4 px-5 py-5 md:px-6">
        {employee.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${getApiOrigin()}${employee.avatarUrl}`} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-violet-50 text-lg font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-200">{initials(employee)}</span>
        )}
        <div className="min-w-0 flex-1 basis-60">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id="employee-name" className="min-w-0 break-words text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{name}</h2>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300" title={paused ? t('Ne reçoit ni campagne, ni formation, ni rappel') : t('Reçoit les campagnes et les formations')}>
              <span aria-hidden className={`h-2 w-2 rounded-full ${paused ? 'bg-slate-400' : 'bg-emerald-500'}`} />{paused ? t('En pause') : t('Actif')}
            </span>
          </div>
          <p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-300">
            {employee.email}
            {where.length > 0 && <span className="break-normal text-slate-500 dark:text-slate-400"> · {where.join(' · ')}</span>}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>{t('Ajouté le {date}', { date: date(employee.createdAt, locale) })}{origin ? ` · ${origin}` : ''}</span>
            <span className="inline-flex flex-wrap items-center gap-x-1.5">
              <Users size={13} aria-hidden /><span className="sr-only">{t('Groupes')} :</span>
              {employee.groups.length === 0 ? t('Aucun groupe') : employee.groups.map((g, i) => <span key={g.id}><Link href={`/employees?group=${g.id}`} className="rounded font-medium text-slate-700 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 dark:hover:text-violet-300">{g.name}</Link>{i < employee.groups.length - 1 ? ',' : ''}</span>)}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {canAssign && !paused && <button type="button" onClick={onAssign} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-sm outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{t('Assigner une formation')}</button>}
          {menu.length > 0 && <DropdownMenu ariaLabel={t('Plus d’actions')} trigger={<MoreHorizontal size={18} aria-hidden />} triggerClassName="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 outline-none transition-colors hover:bg-slate-50 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400/50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800" items={menu} />}
        </div>
      </div>

      {paused && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-slate-100 bg-slate-50 px-5 py-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300 md:px-6">
          <span>{t('En pause : cette personne ne reçoit ni campagne, ni formation, ni rappel, et ne compte pas dans votre abonnement.')}</span>
          {canResume && <button type="button" onClick={onResume} disabled={resuming} className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100">{resuming ? t('En cours…') : t('Réactiver')}</button>}
        </div>
      )}

      {showStrip && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-slate-100 px-5 py-4 dark:border-slate-800 md:px-6 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
          {summary && <TrainingProgress summary={summary} />}
          {summary && (
            <Fact label={t('Prochaine échéance')}>
              {summary.nextDueAt ? <><span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{date(summary.nextDueAt, locale)}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{dueWords(summary.nextDueAt, new Date(), t)}</span></> : <span className="text-sm text-slate-500 dark:text-slate-400">{t('Pas d’échéance prévue')}</span>}
            </Fact>
          )}
          {summary && (
            <Fact label={t('Dernière activité')}>
              {summary.lastActivityAt ? <><span className="text-sm font-semibold text-slate-900 dark:text-slate-100" title={new Date(summary.lastActivityAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })}>{activityWords(summary.lastActivityAt, new Date(), t)}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{t('en formation')}</span></> : <span className="text-sm text-slate-500 dark:text-slate-400">{t('Aucune activité enregistrée')}</span>}
            </Fact>
          )}
          {simulations && (
            <Fact label={t('Simulations')}>
              {simulations.received === 0 ? <span className="text-sm text-slate-500 dark:text-slate-400">{t('Aucune reçue')}</span> : <><span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('{count, plural, one {# reçue} other {# reçues}}', { count: simulations.received })}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{simulations.clicked === 0 ? t('aucun clic enregistré') : t('{count, plural, one {# a cliqué} other {# ont cliqué}}', { count: simulations.clicked })}</span></>}
            </Fact>
          )}
        </dl>
      )}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt><dd>{children}</dd></div>;
}

/** « 5/7 terminées » with its bar: how much of what was assigned is done, and in one line what the rest looks like. Late work says so in words and in red text; none of it is invented. */
function TrainingProgress({ summary }: { summary: LearningSummary }) {
  const t = useT();
  const open = summary.assigned - summary.completed;
  const percent = progressPercent(summary);
  const label = summary.state === 'NEVER_STARTED' ? t('À démarrer') : learningLabel(summary, t).label;
  const tone = TONE[summary.state];
  return (
    <div className="col-span-2 min-w-0 lg:col-span-1">
      <dt className="mb-1 text-xs font-medium text-slate-500 dark:text-slate-400">{t('Formations')}</dt>
      <dd>
        {percent === null ? <span className="text-sm text-slate-500 dark:text-slate-400">{t('Aucune formation assignée')}</span> : (
          <>
            <p className="flex items-baseline gap-1.5"><span className="text-xl font-semibold tabular-nums text-slate-950 dark:text-slate-100">{summary.completed}/{summary.assigned}</span><span className="text-sm text-slate-600 dark:text-slate-300">{t('{completed, plural, one {terminée} other {terminées}}', { completed: summary.completed })}</span></p>
            <span aria-hidden className="mt-1.5 block h-1.5 w-full max-w-[16rem] overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${tone.fill}`} style={{ width: `${percent}%` }} /></span>
            <p className={`mt-1.5 flex items-center gap-1 text-xs ${summary.state === 'OVERDUE' ? 'font-semibold text-rose-700 dark:text-rose-300' : summary.state === 'INVITE_FAILED' ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`}>
              {(summary.state === 'OVERDUE' || summary.state === 'INVITE_FAILED') && <AlertCircle size={13} aria-hidden />}
              {summary.state === 'UP_TO_DATE' ? t('À jour : tout est terminé') : `${label}${open > 0 && summary.state !== 'OVERDUE' ? ` · ${t('{count, plural, one {# à terminer} other {# à terminer}}', { count: open })}` : ''}`}
            </p>
          </>
        )}
      </dd>
    </div>
  );
}
