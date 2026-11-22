"use client";

import { EyeOff, KeyRound, MousePointerClick, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { CARD, SectionHeading, TONE, useGrown } from '../campaign-report/parts';
import { buildReactionRows, reportSplit, wholePercent, type ReactionGroupId, type ReactionPartition } from '../campaign-report/report-model';
import { withPercent } from '../../lib/format-locale';
import { useT } from '../../lib/i18n';

const ICON: Record<ReactionGroupId, LucideIcon> = { reported: ShieldCheck, passive: EyeOff, clicked: MousePointerClick, submitted: KeyRound };

/**
 * "How did the collaborators react?" One bar for everyone who received the message, in four groups, best outcome first — every collaborator in ONE group (their most
 * significant action), so the parts always add up to the whole. Each group says in a sentence what it means: nothing has to be opened to be understood.
 */
export function SharedReactions({ partition }: { partition: ReactionPartition }) {
  const t = useT();
  const grown = useGrown();
  const rows = buildReactionRows(partition);
  const split = reportSplit(partition);
  const [active, setActive] = useState<ReactionGroupId | null>(null);

  const LABEL: Record<ReactionGroupId, { title: string; hint: string }> = {
    reported: { title: t('Ont signalé avant tout clic'), hint: t('Le bon réflexe : le message a été signalé avant toute visite de la page.') },
    passive: { title: t('Aucune action constatée'), hint: t('Ni clic, ni saisie, ni signalement enregistrés. Le message a pu être lu ou non : l’ouverture est un indicateur peu fiable.') },
    clicked: { title: t('Ont cliqué, sans saisir d’identifiants'), hint: t('Clic sur le lien ou visite de la page de simulation.') },
    submitted: { title: t('Ont saisi des identifiants'), hint: t('Formulaire de la page de simulation validé.') },
  };
  const aria = t('Répartition des {total} personnes : {list}.', { total: partition.total, list: rows.map((r) => `${r.count} ${LABEL[r.id].title.toLowerCase()}`).join(', ') });

  return (
    <section id="reactions" aria-labelledby="reactions-titre" className="scroll-mt-24 print:break-inside-avoid">
      <SectionHeading id="reactions-titre" title={t('Comment les collaborateurs ont réagi')} description={t('Chaque personne apparaît une seule fois, selon son action la plus significative. Total : {count, plural, one {# personne} other {# personnes}}.', { count: partition.total })} />
      <div className={`${CARD} p-6 sm:p-8`}>
        <div className="flex h-10 w-full gap-0.5" role="img" aria-label={aria} onMouseLeave={() => setActive(null)}>
          {rows.filter((r) => r.count > 0).map((r) => (
            <div
              key={r.id}
              onMouseEnter={() => setActive(r.id)}
              className="h-full min-w-1.5 first:rounded-l-lg last:rounded-r-lg transition-[flex-grow,opacity] [transition-duration:700ms,150ms] ease-out motion-reduce:transition-none"
              style={{ flexGrow: grown ? r.count : 0, flexBasis: 0, background: TONE[r.tone].bar, opacity: active && active !== r.id ? 0.3 : 1 }}
            />
          ))}
        </div>

        <ul className="mt-6 divide-y divide-slate-100" onMouseLeave={() => setActive(null)}>
          {rows.map((r) => {
            const Icon = ICON[r.id];
            return (
              <li key={r.id} onMouseEnter={() => setActive(r.id)} className={`grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-4 gap-y-1 rounded-xl px-2 py-4 transition-colors motion-reduce:transition-none ${active === r.id ? 'bg-slate-50' : ''}`}>
                <span aria-hidden className="row-span-1 mt-1.5 h-3 w-3 shrink-0 rounded-[4px]" style={{ background: TONE[r.tone].bar, opacity: r.count === 0 ? 0.35 : 1 }} />
                <p className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-slate-950"><Icon size={16} aria-hidden className={`shrink-0 ${TONE[r.tone].text}`} />{LABEL[r.id].title}</p>
                <p className="flex shrink-0 items-baseline gap-3 text-right">
                  <span className="text-2xl font-bold leading-none text-slate-950">{r.count}</span>
                  <span className="w-12 text-sm text-slate-500">{withPercent(wholePercent(r.share))}</span>
                </p>
                <div className="col-start-2 col-end-4 min-w-0">
                  <p className="text-sm leading-6 text-slate-500">{LABEL[r.id].hint}</p>
                  {r.laterReported !== null && r.count > 0 && (
                    <p className="mt-1 text-sm leading-6 text-slate-600">
                      {r.laterReported > 0 ? t('{count, plural, one {dont # a signalé le message ensuite} other {dont # ont signalé le message ensuite}}', { count: r.laterReported }) : t('Aucun n’a signalé le message ensuite')}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {split && split.before + split.after > 0 && (
          <p className="mt-3 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-500">
            {t('{total, plural, one {# signalement} other {# signalements}} au total : {before} avant tout clic, {after} après un clic ou une saisie. Le taux de signalement les compte tous.', { total: split.before + split.after, before: split.before, after: split.after })}
          </p>
        )}
      </div>
    </section>
  );
}
