"use client";

import { Lock, Users } from 'lucide-react';
import { CARD, SectionHeading, TONE, useGrown } from '../campaign-report/parts';
import { pct, sendsText } from './parts';
import { useT } from '../../lib/i18n';
import { populationReading } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';

/**
 * « By group »: where clicks concentrate. Only the groups the server returned appear — it applies the organisation's confidentiality threshold, so a group
 * smaller than it is never sent, let alone shown. A group is called out only when its click rate exceeds the whole's by the server's deviation cutoff on a
 * sample that can be read. Every empty case says why, calmly.
 */
export function PopulationSection({ overview }: { overview: ReportOverview }) {
  const t = useT();
  const grown = useGrown();
  const reading = populationReading(overview);
  if (reading.kind === 'blanked') return null;

  const deviation = Math.round((overview.constants?.thresholds.GROUP_DEVIATION ?? 0.15) * 100);
  return (
    <section id="population" aria-labelledby="population-title" className="scroll-mt-24">
      <SectionHeading id="population-title" title={t('Par groupe')} description={reading.kind === 'groups'
        ? t('Le taux de clic de chaque groupe, comparé à celui de l’ensemble ({rate}). Seuls les groupes d’au moins {min} personnes sont affichés : en dessous, les résultats risqueraient de désigner des individus.', { rate: pct(reading.clickRate), min: reading.minGroupSize })
        : t('Les résultats agrégés par groupe, lorsque la taille des groupes le permet.')} />
      <div className={`${CARD} overflow-hidden`}>
        {reading.kind === 'group-filter' && (
          <p className="flex items-start gap-3 px-6 py-8 text-sm leading-6 text-slate-600 dark:text-slate-300"><Users size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{reading.groupName ? t('Ce rapport porte déjà sur le seul groupe « {name} » : la comparaison entre groupes n’a pas de sens ici. Retirez le filtre de groupe pour voir tous les groupes.', { name: reading.groupName }) : t('Ce rapport porte déjà sur un seul groupe : retirez le filtre de groupe pour comparer les groupes.')}</p>
        )}
        {reading.kind === 'none' && (
          <p className="flex items-start gap-3 px-6 py-8 text-sm leading-6 text-slate-600 dark:text-slate-300"><Lock size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{t('Aucun groupe ne compte au moins {min} destinataires sur cette période : pour protéger les personnes, aucun résultat par groupe n’est affiché. Élargissez la période ou lancez des campagnes plus larges. Le seuil se règle dans Paramètres → Human Risk.', { min: reading.minGroupSize })}</p>
        )}
        {reading.kind === 'groups' && (
          <ul aria-label={t('Groupes')} className="divide-y divide-slate-100 dark:divide-slate-800">
            {reading.rows.map((g) => {
              const tone = g.notable ? TONE.watch : TONE.neutral;
              return (
                <li key={g.groupId} className="grid gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_auto] md:items-center md:px-6">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100">
                      <span className="break-words">{g.name}</span>
                      {g.notable && <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{t('Écart de {points} points', { points: g.deltaPoints })}</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('{people, plural, one {# personne} other {# personnes}}', { people: g.people })} · {sendsText(t, g.sent)}{g.reliability !== 'reliable' && ` · ${g.reliability === 'insufficient' ? t('trop peu d’envois pour conclure') : t('lecture indicative')}`}</p>
                  </div>
                  <div className="min-w-0">
                    <div className="relative h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={t('{name} : taux de clic {rate}, {delta} par rapport à l’ensemble ({all})', { name: g.name, rate: pct(g.clickRate), delta: g.deltaPoints === 0 ? t('identique') : `${g.deltaPoints > 0 ? '+' : '−'}${Math.abs(g.deltaPoints)} pts`, all: pct(reading.clickRate) })}>
                      <div className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${grown ? Math.min(100, g.clickRate * 100) : 0}%`, minWidth: grown && g.clickRate > 0 ? 4 : 0, background: tone.bar }} />
                      <span aria-hidden className="absolute -top-1 h-4 w-0.5 rounded bg-slate-700 dark:bg-slate-200" style={{ left: `${Math.min(100, reading.clickRate * 100)}%` }} />
                    </div>
                  </div>
                  <dl className="flex gap-5 text-right">
                    {([[t('Clic'), g.clickRate], [t('Saisie'), g.submissionRate], [t('Signalement'), g.reportRate]] as Array<[string, number]>).map(([label, value]) => (
                      <div key={label} className="w-[4.25rem]"><dd className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{pct(value)}</dd><dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt></div>
                    ))}
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
        {reading.kind === 'groups' && <p className="border-t border-slate-100 px-6 py-3 text-xs leading-5 text-slate-500 dark:border-slate-800 dark:text-slate-400">{t('Le trait vertical marque le taux de clic de l’ensemble. Un groupe est signalé à partir de {points} points d’écart, sur un échantillon lisible. Une personne peut appartenir à plusieurs groupes.', { points: deviation })}</p>}
      </div>
    </section>
  );
}
