'use client';

import Link from 'next/link';
import { ArrowRight, CreditCard, Database, GraduationCap, History, KeyRound, Lock, Plug, Send, Settings2, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { auditActionLabel, auditChangeLines, isSensitiveAction } from '../../../lib/audit-labels';
import { activityCategory, groupByDay, type ActivityCategory } from '../../../lib/activity-timeline';
import { useLocale, useT } from '../../../lib/i18n';
import { focusRing, panel } from './overview-ui';

export type AuditEntry = { id: string; createdAt: string; actorEmail: string; action: string; metadata?: Record<string, unknown> | null; targetLabel?: string | null };
export type AuditPage = { items: AuditEntry[] };

const ICON: Record<ActivityCategory, typeof History> = {
  settings: Settings2, security: ShieldCheck, access: KeyRound, people: UsersRound, data: Database, billing: CreditCard, integrations: Plug, simulation: Send, training: GraduationCap, modules: Sparkles,
};
const MAX_EVENTS = 6;

/**
 * The latest things people changed, as a chronology: grouped by day, one line per event (what was done, what changed, who did it, at what time), an icon
 * per family of actions. It reads the real audit log (the same `/audit-log` as the full page), leaves out what the platform does on its own, and
 * never invents an entry. The full journal is one link away, in the header and at the foot.
 */
export function ActivityTimeline({ query }: { query: UseQueryResult<AuditPage> }) {
  const t = useT();
  const locale = useLocale();
  // The journal also records what the platform does on its own (risk recalculations…): this feed is about what people changed.
  const recent = (query.data?.items ?? []).filter((entry) => !entry.actorEmail.startsWith('system@')).slice(0, MAX_EVENTS);
  const groups = groupByDay(recent, new Date(), locale);
  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const fullDate = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'full', timeStyle: 'short' });

  return (
    <section id="ov-activity" tabIndex={-1} aria-labelledby="ov-activity-title" className="scroll-mt-28 outline-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="ov-activity-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Dernières activités')}</h2>
        <Link href="/settings/organization/audit-log" className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${focusRing}`}>{t('Voir tout le journal')}<ArrowRight size={15} aria-hidden /></Link>
      </div>

      <div className={`${panel} mt-1 px-5 py-5`}>
        {query.isLoading ? (
          <div role="status" className="space-y-4"><span className="sr-only">{t('Chargement du journal…')}</span>{[0, 1, 2].map((i) => <div key={i} className="flex gap-3"><span className="h-8 w-8 animate-pulse rounded-full bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><span className="flex-1 space-y-2 pt-1"><span className="block h-3.5 w-1/2 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><span className="block h-3 w-1/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></span></div>)}</div>
        ) : query.isError ? (
          <p role="alert" className="text-sm text-slate-700 dark:text-slate-300">{t('Impossible de charger le journal.')} <button type="button" onClick={() => void query.refetch()} className={`rounded font-semibold text-violet-700 underline dark:text-violet-300 ${focusRing}`}>{t('Réessayer')}</button></p>
        ) : groups.length === 0 ? (
          <div className="flex items-start gap-3">
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-500 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"><History size={16} /></span>
            <div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Aucune action enregistrée.')}</p><p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{t('Les changements de réglages, de rôles et de permissions, les exports et les autres actions sensibles apparaîtront ici dès qu’ils auront lieu.')}</p></div>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <div key={group.key} role="group" aria-label={group.label}>
                <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">{group.label}</h3>
                <ol className="relative mt-3 space-y-5 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                  {group.items.map((entry) => {
                    const Icon = ICON[activityCategory(entry.action)];
                    const lines = auditChangeLines(entry.action, entry.metadata).slice(0, 2);
                    return (
                      <li key={entry.id} className="relative flex items-start gap-3">
                        <span aria-hidden className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"><Icon size={15} /></span>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-slate-100">{auditActionLabel(entry.action)}{isSensitiveAction(entry.action) && <><Lock size={12} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" /><span className="sr-only">{t('Action sensible')}</span></>}</p>
                          {lines.map((line) => <p key={line} className="mt-0.5 truncate text-[13px] text-slate-700 dark:text-slate-300">{line}</p>)}
                          <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">{t('Par {email}', { email: entry.actorEmail })}{entry.targetLabel ? ` · ${t('Concerne {name}', { name: entry.targetLabel })}` : ''}</p>
                        </div>
                        <time dateTime={entry.createdAt} title={fullDate(entry.createdAt)} className="shrink-0 pt-1 text-xs tabular-nums text-slate-600 dark:text-slate-400">{time(entry.createdAt)}</time>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
