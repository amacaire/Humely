"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, Lightbulb, Send, ShieldAlert } from 'lucide-react';
import type { AttentionItem, Recommendation } from './dashboard-utils';
import { useCanOpen } from '../../lib/use-can-open';
import { useT } from '../../lib/i18n';

const TONE = {
  alert: { icon: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300', Icon: ShieldAlert },
  warn: { icon: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', Icon: AlertTriangle },
  info: { icon: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', Icon: Send },
} as const;

const MAX_ITEMS = 4;
const quietLink = 'inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10';
const solidLink = 'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900';

/**
 * "À faire maintenant": three kinds of things, told apart. What can be done right now (a draft to launch, a campaign to resume — the first one gets the one filled button),
 * what the data suggests (at most two recommendations, each with what was observed, what to do and where), and — only when there is nothing to do — a calm "rien d'urgent".
 * Items whose page the member cannot open are not listed; nothing is invented.
 */
export function AttentionList({ items, recommendations = [] }: { items: AttentionItem[]; recommendations?: Recommendation[] }) {
  const t = useT();
  const canOpen = useCanOpen();
  const mine = items.filter((item) => canOpen(item.href));
  const shown = mine.slice(0, MAX_ITEMS);
  const hidden = mine.length - shown.length;
  const advice = recommendations.filter((r) => r.headline);
  return (
    <section data-tour="dash-todo" aria-labelledby="attention-title" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <h3 id="attention-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('À faire maintenant')}</h3>

      {shown.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden />{t('Rien d’urgent : aucune action n’est requise.')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {shown.map((item, index) => {
            const tone = TONE[item.tone];
            const Icon = item.id.startsWith('sched') ? CalendarClock : tone.Icon;
            return (
              <li key={item.id} className="flex items-start gap-3 py-3">
                <span aria-hidden className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone.icon}`}><Icon size={15} /></span>
                <span className="min-w-0 flex-1 self-center">
                  <span className="block text-[13px] font-semibold text-slate-900 dark:text-slate-100">{item.title}</span>
                  {item.detail && <span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-400">{item.detail}</span>}
                  {typeof item.progress === 'number' && <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress} aria-label={t('Avancement de l’envoi')} className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-violet-500" style={{ width: `${item.progress}%` }} /></span>}
                </span>
                <Link href={item.href} aria-label={`${item.cta} : ${item.title}`} className={`${index === 0 && (item.tone !== 'info' || item.id === 'drafts') ? solidLink : quietLink} self-center`}>{item.cta}<ArrowRight size={13} aria-hidden /></Link>
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && canOpen('/campaigns') && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{t('{count, plural, one {+ {count} autre sur la page} other {+ {count} autres sur la page}}', { count: hidden })} <Link href="/campaigns" className="font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Campagnes')}</Link>.</p>}

      {advice.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"><Lightbulb size={13} aria-hidden className="text-violet-600 dark:text-violet-400" />{advice.length > 1 ? t('Recommandations') : t('Recommandation')}</h4>
          <ul className="mt-2 space-y-3">
            {advice.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5">
                <p className="min-w-0 flex-1 basis-60 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-900 dark:text-slate-100">{r.headline}</span>{r.action ? ` ${r.action}` : ''}</p>
                {r.href && r.cta && canOpen(r.href.split('?')[0]) && <Link href={r.href} className={quietLink}>{r.cta}<ArrowRight size={13} aria-hidden /></Link>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
