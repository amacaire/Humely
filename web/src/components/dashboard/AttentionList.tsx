"use client";

import Link from 'next/link';
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, Lightbulb, Send, ShieldAlert } from 'lucide-react';
import type { AttentionItem } from './dashboard-utils';
import { useCanOpen } from '../../lib/use-can-open';
import { useT } from '../../lib/i18n';

const TONE = {
  alert: { icon: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300', Icon: ShieldAlert },
  warn: { icon: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', Icon: AlertTriangle },
  info: { icon: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', Icon: Send },
} as const;

const MAX_ITEMS = 4;

/** "À faire maintenant": only what needs a decision now (already ordered by urgency), plus one piece of advice. An empty list says so. */
export function AttentionList({ items, advice }: { items: AttentionItem[]; advice?: string }) {
  // An item whose page the member cannot open is not theirs to act on: it is not listed (and the API would refuse the page's data anyway).
  const t = useT();
  const canOpen = useCanOpen();
  const mine = items.filter((item) => canOpen(item.href));
  const shown = mine.slice(0, MAX_ITEMS);
  const hidden = mine.length - shown.length;
  return (
    <section data-tour="dash-todo" aria-labelledby="attention-title" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <h3 id="attention-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('À faire maintenant')}</h3>

      {shown.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden />{t('Rien d’urgent : aucune action n’est requise.')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {shown.map((item) => {
            const tone = TONE[item.tone];
            const Icon = item.id.startsWith('sched') ? CalendarClock : tone.Icon;
            return (
              <li key={item.id}>
                <Link href={item.href} className="group flex items-start gap-3 py-3 outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500">
                  <span aria-hidden className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone.icon}`}><Icon size={15} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-slate-900 dark:text-slate-100">{item.title}</span>
                    {item.detail && <span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{item.detail}</span>}
                    {typeof item.progress === 'number' && <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress} aria-label={t('Avancement de l’envoi')} className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="block h-full rounded-full bg-violet-500" style={{ width: `${item.progress}%` }} /></span>}
                  </span>
                  <span className="mt-1 flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700 group-hover:underline dark:text-violet-400">{item.cta}<ArrowRight size={13} aria-hidden /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && canOpen('/campaigns') && <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{t('{count, plural, one {+ {count} autre sur la page} other {+ {count} autres sur la page}}', { count: hidden })} <Link href="/campaigns" className="font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Campagnes')}</Link>.</p>}

      {advice && (
        <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-violet-50/70 px-4 py-3 text-xs leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200"><Lightbulb size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" /><span><span className="font-semibold">{t('Conseil :')} </span>{advice}</span></p>
      )}
    </section>
  );
}
