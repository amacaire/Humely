"use client";

import { EyeOff, KeyRound, MousePointerClick, ShieldCheck, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { CARD, Disclosure, SectionHeading, TONE, useGrown } from '../campaign-report/parts';
import { wholePercent, type ReactionGroupId } from '../campaign-report/report-model';
import { delayText, sendsText } from './parts';
import { withPercent } from '../../lib/format-locale';
import { useT } from '../../lib/i18n';
import type { ReportOverview } from '../../lib/report-overview';
import type { ReactionRow } from '../campaign-report/report-model';

const ICON: Record<ReactionGroupId, LucideIcon> = { reported: ShieldCheck, passive: EyeOff, clicked: MousePointerClick, submitted: KeyRound };

/**
 * « What happened after each send »: one bar for every send of the period, split into four groups, best outcome first. Each send is in ONE group — the most
 * significant reaction observed — so the parts always add up to the total: a partition, not a funnel. The list under the bar is its accessible twin (counts and
 * shares in text); hovering or focusing a row lights up its segment. Below: how fast people reacted, how many distinct people, and what was set aside.
 */
export function BehaviourSection({ overview, rows }: { overview: ReportOverview; rows: ReactionRow[] | null }) {
  const t = useT();
  const grown = useGrown();
  const [active, setActive] = useState<ReactionGroupId | null>(null);
  if (!rows) return null;
  const total = rows.reduce((s, r) => s + r.count, 0);

  const LABEL: Record<ReactionGroupId, { title: string; hint: string }> = {
    reported: { title: t('Signalés avant tout clic'), hint: t('Le bon réflexe : le message a été signalé avant toute visite de la page.') },
    passive: { title: t('Aucune action constatée'), hint: t('Ni clic, ni saisie, ni signalement enregistrés. Le message a pu être lu ou non : l’ouverture est un indicateur peu fiable.') },
    clicked: { title: t('Cliqués, sans saisie d’identifiants'), hint: t('Clic sur le lien ou visite de la page de simulation.') },
    submitted: { title: t('Identifiants saisis'), hint: t('Formulaire de la page de simulation validé.') },
  };
  const aria = t('Répartition des {total} envois : {list}.', { total, list: rows.map((r) => `${r.count} ${LABEL[r.id].title.toLowerCase()}`).join(', ') });
  const { timing, people, excluded } = overview;
  const excludedTotal = excluded ? excluded.automated + excluded.late + excluded.afterReveal : 0;

  return (
    <section id="comportements" aria-labelledby="comportements-title" className="scroll-mt-24">
      <SectionHeading id="comportements-title" title={t('Ce qui s’est passé après chaque envoi')} description={t('Chaque envoi est compté une seule fois, selon la réaction la plus significative observée. Total : {sends}.', { sends: sendsText(t, total) })} />
      <div className={`${CARD} p-6`}>
        <div className="flex h-9 w-full gap-0.5" role="img" aria-label={aria} onMouseLeave={() => setActive(null)}>
          {rows.filter((r) => r.count > 0).map((r) => (
            <div key={r.id} onMouseEnter={() => setActive(r.id)} className="h-full min-w-1.5 transition-[flex-grow,opacity] [transition-duration:700ms,150ms] first:rounded-l-lg last:rounded-r-lg ease-out motion-reduce:transition-none"
              style={{ flexGrow: grown ? r.count : 0, flexBasis: 0, background: TONE[r.tone].bar, opacity: active && active !== r.id ? 0.3 : 1 }} />
          ))}
        </div>
        <ul className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((r) => {
            const Icon = ICON[r.id];
            return (
              <li key={r.id} tabIndex={0} onMouseEnter={() => setActive(r.id)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(r.id)} onBlur={() => setActive(null)}
                className={`flex items-start gap-4 rounded-xl px-2 py-3.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${active === r.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''}`}>
                <span aria-hidden className="mt-1 h-3 w-3 shrink-0 rounded-[4px]" style={{ background: TONE[r.tone].bar, opacity: r.count === 0 ? 0.35 : 1 }} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Icon size={15} aria-hidden className={TONE[r.tone].text} />{LABEL[r.id].title}</span>
                  <span className="mt-0.5 block text-sm leading-5 text-slate-500 dark:text-slate-400">{LABEL[r.id].hint}</span>
                  {r.laterReported !== null && r.count > 0 && (
                    <span className="mt-0.5 block text-sm text-slate-600 dark:text-slate-300">
                      {r.laterReported > 0 ? t('{count, plural, one {dont # a signalé le message ensuite} other {dont # ont signalé le message ensuite}}', { count: r.laterReported }) : t('Aucun n’a signalé le message ensuite')}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-baseline gap-3 text-right">
                  <span className="text-xl font-bold leading-none tabular-nums text-slate-950 dark:text-slate-50">{r.count}</span>
                  <span className="w-12 text-sm tabular-nums text-slate-500 dark:text-slate-400">{withPercent(wholePercent(r.share))}</span>
                </span>
              </li>
            );
          })}
        </ul>

        {(timing || people || excludedTotal > 0) && (
          <Disclosure title={t('Délais, personnes concernées et interactions écartées')} summary={t('Pour aller plus loin que la répartition')} className="mt-3 border-t border-slate-100 dark:border-slate-800">
            <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
              {timing && timing.clickMedianMinutes !== null && (
                <div><dt className="text-slate-500 dark:text-slate-400">{t('Délai médian avant un clic')}</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">{delayText(t, timing.clickMedianMinutes)}{timing.clickWithinHourShare !== null && <span className="font-normal text-slate-500 dark:text-slate-400"> · {t('{percent} dans l’heure suivant l’envoi', { percent: withPercent(wholePercent(timing.clickWithinHourShare)) })}</span>}</dd></div>
              )}
              {timing && timing.reportMedianMinutes !== null && (
                <div><dt className="text-slate-500 dark:text-slate-400">{t('Délai médian avant un signalement')}</dt><dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">{delayText(t, timing.reportMedianMinutes)}</dd></div>
              )}
              {people && (
                <div className="sm:col-span-2"><dt className="text-slate-500 dark:text-slate-400">{t('Personnes distinctes')}</dt><dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                  {t('{total, plural, one {# personne a reçu} other {# personnes ont reçu}} au moins une simulation ; {clicked} ont cliqué au moins une fois, {submitted} ont saisi des identifiants, {reported} ont signalé au moins un message.', { total: people.distinct, clicked: people.clickedAtLeastOnce, submitted: people.submittedAtLeastOnce, reported: people.reportedAtLeastOnce })}
                  {people.clickedInSeveralCampaigns > 0 && <> {t('{count, plural, one {# a cliqué dans plusieurs campagnes} other {# ont cliqué dans plusieurs campagnes}}.', { count: people.clickedInSeveralCampaigns })}</>}
                </dd></div>
              )}
              {excluded && excludedTotal > 0 && (
                <div className="sm:col-span-2"><dt className="text-slate-500 dark:text-slate-400">{t('Interactions écartées des chiffres')}</dt><dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                  {t('{total, plural, one {# interaction n’est pas comptée} other {# interactions ne sont pas comptées}} : {automated} d’origine automatique (robots de sécurité), {late} après la fin de la période d’observation, {afterReveal} après la révélation de la simulation.', { total: excludedTotal, automated: excluded.automated, late: excluded.late, afterReveal: excluded.afterReveal })}
                </dd></div>
              )}
            </dl>
          </Disclosure>
        )}
      </div>
    </section>
  );
}
