"use client";

import { MousePointerClick, ShieldCheck, ShieldOff, KeyRound, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useT } from '../../lib/i18n';
import { withPercent } from '../../lib/format-locale';
import { REACTION_GROUPS, waffleCaption, type ReactionId, type ReactionSummary } from './dashboard-utils';

const ICONS: Record<ReactionId, LucideIcon> = { reported: ShieldCheck, passive: ShieldOff, clicked: MousePointerClick, submitted: KeyRound };

/**
 * "If 100 people had received the fake e-mail, what would they have done?" A 10x10 grid where each square is 1 % of the
 * period's sends, filled from the best reaction to the worst so the green and red masses can be compared at a glance. Each
 * send is counted once, by its final reaction — `submissionRate` (the Reports page's rate) is quoted beside it, so a
 * password entered then reported is never lost from sight.
 */
export function ReactionWaffle({ summary, submissionRate = null }: { summary: ReactionSummary; submissionRate?: number | null }) {
  const t = useT();
  const [active, setActive] = useState<ReactionId | null>(null);
  const cells = useMemo(() => summary.groups.flatMap((g) => Array.from({ length: g.percent }, () => g.id)), [summary]);

  return (
    <section aria-labelledby="waffle-title" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <h3 id="waffle-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('Face à un faux message, que font vos équipes ?')}</h3>
      {summary.total > 0 && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{waffleCaption(summary.total)}</p>}

      {summary.total === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-400 dark:border-slate-700 dark:text-slate-500">{t('Aucune campagne aux résultats définitifs sur cette période.')}</p>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-5">
          <div
            role="img"
            aria-label={t('Sur 100 destinataires : {list}.', { list: summary.groups.map((g) => `${g.percent} ${t(REACTION_GROUPS.find((r) => r.id === g.id)!.label).toLowerCase()}`).join(', ') })}
            className="grid w-[184px] shrink-0 grid-cols-10 gap-[3px]"
            onMouseLeave={() => setActive(null)}
          >
            {cells.map((id, index) => {
              const group = REACTION_GROUPS.find((g) => g.id === id)!;
              return <span key={index} title={t(group.label)} onMouseEnter={() => setActive(id)} className="aspect-square rounded-[3px] transition-opacity motion-reduce:transition-none" style={{ background: group.color, opacity: active && active !== id ? 0.2 : 1 }} />;
            })}
          </div>

          <ul className="min-w-[210px] flex-1 space-y-1" onMouseLeave={() => setActive(null)}>
            {REACTION_GROUPS.map((group) => {
              const item = summary.groups.find((g) => g.id === group.id)!;
              const Icon = ICONS[group.id];
              return (
                // Focusable too: the keyboard highlights a group's squares like the mouse does.
                <li key={group.id} tabIndex={0} onMouseEnter={() => setActive(group.id)} onFocus={() => setActive(group.id)} onBlur={() => setActive(null)} className={`flex items-center gap-3 rounded-xl px-3 py-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${active === group.id ? 'bg-slate-50 dark:bg-slate-800' : ''}`}>
                  <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-[4px]" style={{ background: group.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900 dark:text-slate-100"><Icon size={13} aria-hidden className="text-slate-400" />{t(group.label)}</span>
                    <span className="block text-[11px] text-slate-400 dark:text-slate-500">{t(group.hint)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-lg font-bold leading-tight text-slate-950 dark:text-slate-100">{withPercent(item.percent)}</span>
                    <span className="block text-[10px] text-slate-400 dark:text-slate-500">{t('{count} sur {total}', { count: item.count, total: summary.total })}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="basis-full text-[11px] leading-5 text-slate-400 dark:text-slate-500">
            {t('Chaque envoi compte une fois, selon sa réaction la plus grave : une personne qui a cliqué ou saisi son mot de passe puis signalé le message est comptée avec son clic ou sa saisie ; un signalement ne passe devant que s’il précède tout clic. Le taux de signalement, lui, compte tous les signalements.')}
            {submissionRate !== null && <> {t('Mots de passe saisis, signalés ou non :')} <span className="font-semibold text-slate-600 dark:text-slate-300">{withPercent(Math.round(submissionRate * 100))}</span>.</>}
          </p>
        </div>
      )}
    </section>
  );
}
