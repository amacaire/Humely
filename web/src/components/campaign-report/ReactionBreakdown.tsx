"use client";

import { EyeOff, KeyRound, MousePointerClick, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { CARD, SectionHeading, TONE, useGrown } from './parts';
import { buildReactionRows, reportSplit, wholePercent, type ReactionGroupId, type ReactionPartition } from './report-model';
import { withPercent } from '../../lib/format-locale';
import { useT } from '../../lib/i18n';

const ICON: Record<ReactionGroupId, LucideIcon> = { reported: ShieldCheck, passive: EyeOff, clicked: MousePointerClick, submitted: KeyRound };

/**
 * "What did each person do?" One bar for everyone who received the message, split into four readable groups, best outcome first. Every person is in ONE group
 * (their most significant action), so the parts always add up to the total — this is a partition, not a funnel. The list under it is the accessible twin of the
 * bar and the way to read definitions; hovering or focusing a row lights up its segment.
 */
export function ReactionBreakdown({ partition }: { partition: ReactionPartition }) {
  const t = useT();
  const grown = useGrown();
  const rows = buildReactionRows(partition);
  const split = reportSplit(partition);
  const [active, setActive] = useState<ReactionGroupId | null>(null);
  const [open, setOpen] = useState<ReactionGroupId | null>(null);
  const highlighted = active ?? open;

  const LABEL: Record<ReactionGroupId, { title: string; hint: string }> = {
    reported: { title: t('Ont signalé avant tout clic'), hint: t('Le bon réflexe : le message a été signalé avant toute visite de la page.') },
    passive: { title: t('Aucune action constatée'), hint: t('Ni clic, ni saisie, ni signalement enregistrés. Le message a pu être lu ou non : l’ouverture est un indicateur peu fiable.') },
    clicked: { title: t('Ont cliqué, sans saisir d’identifiants'), hint: t('Clic sur le lien ou visite de la page de simulation.') },
    submitted: { title: t('Ont saisi des identifiants'), hint: t('Formulaire de la page de simulation validé.') },
  };

  const description = t('Chaque personne apparaît une seule fois, selon son action la plus significative. Total : {count, plural, one {# personne} other {# personnes}}.', { count: partition.total });
  const aria = t('Répartition des {total} personnes : {list}.', { total: partition.total, list: rows.map((r) => `${r.count} ${LABEL[r.id].title.toLowerCase()}`).join(', ') });
  const errors = rows.filter((r) => r.id === 'clicked' || r.id === 'submitted').reduce((sum, r) => sum + r.count, 0);

  return (
    <section id="comportements" aria-labelledby="comportements-title" className="scroll-mt-36">
      <SectionHeading id="comportements-title" title={t('Ce que chacun a fait')} description={description} />
      <div className={`${CARD} p-6`}>
        <div className="flex h-9 w-full gap-0.5" role="img" aria-label={aria} onMouseLeave={() => setActive(null)}>
          {rows.filter((r) => r.count > 0).map((r) => (
            <div
              key={r.id}
              onMouseEnter={() => setActive(r.id)}
              className="h-full min-w-1.5 first:rounded-l-lg last:rounded-r-lg transition-[flex-grow,opacity] [transition-duration:700ms,150ms] ease-out motion-reduce:transition-none"
              style={{ flexGrow: grown ? r.count : 0, flexBasis: 0, background: TONE[r.tone].bar, opacity: highlighted && highlighted !== r.id ? 0.3 : 1 }}
            />
          ))}
        </div>

        <ul className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((r) => {
            const Icon = ICON[r.id];
            const isOpen = open === r.id;
            const panelId = `reaction-${r.id}`;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpen(isOpen ? null : r.id)}
                  onMouseEnter={() => setActive(r.id)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(r.id)}
                  onBlur={() => setActive(null)}
                  className={`flex w-full items-center gap-4 rounded-xl px-2 py-3.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${highlighted === r.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''}`}
                >
                  <span aria-hidden className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: TONE[r.tone].bar, opacity: r.count === 0 ? 0.35 : 1 }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Icon size={15} aria-hidden className={TONE[r.tone].text} />{LABEL[r.id].title}</span>
                    {r.laterReported !== null && r.count > 0 && (
                      <span className="mt-0.5 block text-sm text-slate-500 dark:text-slate-400">
                        {r.laterReported > 0
                          ? t('{count, plural, one {dont # a signalé le message ensuite} other {dont # ont signalé le message ensuite}}', { count: r.laterReported })
                          : t('Aucun n’a signalé le message ensuite')}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-baseline gap-3 text-right">
                    <span className="text-xl font-bold leading-none text-slate-950 dark:text-slate-50">{r.count}</span>
                    <span className="w-12 text-sm text-slate-500 dark:text-slate-400">{withPercent(wholePercent(r.share))}</span>
                  </span>
                </button>
                {isOpen && <p id={panelId} className="px-2 pb-4 pl-9 text-sm leading-6 text-slate-600 dark:text-slate-300">{LABEL[r.id].hint}</p>}
              </li>
            );
          })}
        </ul>

        <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {errors > 0 && <p>{t('Les deux lignes « cliqué » et « saisi » regroupent les {count, plural, one {# personne qui a cliqué} other {# personnes qui ont cliqué}} : saisir des identifiants suppose d’avoir cliqué d’abord.', { count: errors })}</p>}
          {split && split.before + split.after > 0 && (
            <p>{t('{total, plural, one {# signalement} other {# signalements}} au total : {before} avant tout clic, {after} après un clic ou une saisie. Le taux de signalement les compte tous.', { total: split.before + split.after, before: split.before, after: split.after })}</p>
          )}
        </div>
      </div>
    </section>
  );
}
