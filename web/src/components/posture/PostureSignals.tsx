"use client";

import { CARD, SectionHeading } from '../campaign-report/parts';
import { ModuleLink } from './parts';
import { pct } from '../simulation-results/parts';
import { PRIORITY_META, type ActionCenterData, type PriorityBand } from '../../lib/risk';
import { POSTURE_META, type Overview as SentinelOverview } from '../../lib/sentinel';
import { riskPriorities, sentinelPriorities, sentinelReading, simulationPriorities, type PriorityItem } from '../../lib/posture';
import { URGENCY } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';
import { useT, type TFunction } from '../../lib/i18n';
import { useCanOpen } from '../../lib/use-can-open';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Source } from './use-posture-data';

/**
 * « Quels signaux doivent attirer l'attention ? » — Sentinel's state of the identities, shown only when it measures something. It is a TECHNICAL lens (accounts, MFA,
 * privileges): it never enters the human maturity, and is not filtered by period or group (it is the state of today). The page says so.
 */
export function PostureSentinel({ source }: { source: Source<SentinelOverview> }) {
  const t = useT();
  if (source.state !== 'ready' || !source.data) return null;
  const r = sentinelReading(source.data);
  if (r.state !== 'ready') return null;
  const meta = POSTURE_META[r.posture];
  const Icon = meta.icon;
  const stat = (label: string, value: string, sub?: string) => <div key={label}><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-50">{value}</dd>{sub && <dd className="text-xs leading-5 text-slate-500 dark:text-slate-400">{sub}</dd>}</div>;
  return (
    <section id="signaux" aria-labelledby="signaux-title" className="scroll-mt-24">
      <SectionHeading id="signaux-title" title={t('Signaux d’identité (Sentinel)')} description={t('L’hygiène technique des comptes : un complément au risque humain, jamais mélangé à la maturité. État actuel, non filtré par période ni par groupe.')} aside={<ModuleLink href="/sentinel">{t('Ouvrir Sentinel')}</ModuleLink>} />
      <div className={`${CARD} p-6`}>
        <p className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm leading-6 ${meta.tone}`}><Icon size={18} aria-hidden className="mt-0.5 shrink-0" /><span><span className="font-semibold">{meta.title}.</span> {meta.text}</span></p>
        <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          {stat(t('Couverture MFA vérifiable'), r.mfa.rate === null ? '—' : pct(r.mfa.rate), r.mfa.rate === null ? t('Non évaluable') : t('{count, plural, one {# compte évaluable} other {# comptes évaluables}}{partial}', { count: r.mfa.evaluable, partial: r.mfa.partial ? t(' (mesure partielle)') : '' }))}
          {stat(t('Comptes privilégiés à risque'), String(r.privilegedAtRisk), t('sur {count} évaluables', { count: r.privilegedEvaluable }))}
          {stat(t('Constats critiques ouverts'), String(r.openCritical), t('{count} de sévérité élevée', { count: r.openHigh }))}
          {stat(t('Contrôles à jour'), r.stale > 0 || r.notRun > 0 ? t('Incomplets') : t('Oui'), t('{stale} périmés, {notRun} jamais exécutés', { stale: r.stale, notRun: r.notRun }))}
        </dl>
      </div>
    </section>
  );
}

const SEVERITY_LABEL = (t: TFunction, s: string) => ({ CRITICAL: t('Critique'), HIGH: t('Élevée'), MEDIUM: t('Moyenne'), LOW: t('Faible') } as Record<string, string>)[s] ?? s;
const URGENCY_LABEL = (t: TFunction, id: string) => ({ urgent: t('Urgent'), important: t('Important'), preventive: t('Préventif') })[URGENCY[id] ?? 'important'];

/**
 * « Quelles actions prioriser ? » — each module keeps its OWN order (Human Risk's Action Center bands, the simulation rules' urgency, Sentinel's severity); no cross-module
 * score is invented to interleave them. Each action says why (a figure) and leads to the page where it is done — only if this reader may open it.
 */
export function PosturePriorities({ actions, simulation, sentinel, groupFiltered }: { actions: Source<ActionCenterData>; simulation: Source<ReportOverview>; sentinel: Source<SentinelOverview>; groupFiltered: boolean }) {
  const t = useT();
  const canOpen = useCanOpen();
  const risk = actions.state === 'ready' && actions.data && !actions.data.suppressed ? riskPriorities(actions.data.items, 3) : [];
  const sim = simulation.state === 'ready' && simulation.data && simulation.data.hasData ? simulationPriorities(simulation.data, 2) : [];
  const sen = sentinel.state === 'ready' ? sentinelPriorities(sentinel.data, 1) : [];
  const groups: Array<{ title: string; items: PriorityItem[]; more: { href: string; label: string } | null }> = [
    { title: t('Risque humain'), items: risk, more: { href: '/risk/actions', label: t('Toutes les actions prioritaires') } },
    { title: t('Simulation'), items: sim, more: { href: '/simulation/reports', label: t('Voir les résultats de simulation') } },
    { title: t('Sentinel'), items: sen, more: { href: '/sentinel/recommendations', label: t('Toutes les recommandations') } },
  ].filter((g) => g.items.length > 0);

  const tag = (i: PriorityItem) => i.origin === 'risk' ? PRIORITY_META[i.tag as PriorityBand]?.label ?? i.tag : i.origin === 'simulation' ? URGENCY_LABEL(t, i.tag) : SEVERITY_LABEL(t, i.tag);
  const tagClass = (i: PriorityItem) => i.origin === 'risk' ? PRIORITY_META[i.tag as PriorityBand]?.chip ?? '' : 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';

  return (
    <section id="priorites" aria-labelledby="priorites-title" className="scroll-mt-24">
      <SectionHeading id="priorites-title" title={t('Quelles actions prioriser ?')} description={t('Chaque module garde son propre classement : aucun score n’est inventé pour les mélanger. Chaque action dit pourquoi et mène à la page où la traiter.')} />
      {groups.length === 0 ? (
        <div className={`${CARD} px-6 py-8 text-sm leading-6 text-slate-600 dark:text-slate-300`}>{t('Aucune action à signaler sur ce périmètre, ou les données ne permettent pas encore d’en recommander. Ce n’est pas une garantie : vérifiez la fiabilité des mesures ci-dessous.')}</div>
      ) : (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.title} className={`${CARD} overflow-hidden`}>
              <h3 className="border-b border-slate-100 bg-slate-50/70 px-6 py-3 text-sm font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-100">{g.title}</h3>
              <ol className="divide-y divide-slate-100 dark:divide-slate-800">
                {g.items.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-6 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${tagClass(i)}`}>{tag(i)}</span><span className="text-[15px] font-semibold leading-6 text-slate-950 dark:text-slate-50">{i.title}</span></p>
                      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{i.reason}</p>
                    </div>
                    {i.href && canOpen(i.href.split('?')[0]) && <Link href={i.href} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{i.hrefLabel ?? t('Traiter')}<ArrowRight size={14} aria-hidden /></Link>}
                  </li>
                ))}
              </ol>
              {g.more && canOpen(g.more.href) && <div className="border-t border-slate-100 px-6 py-2 dark:border-slate-800"><ModuleLink href={g.more.href}>{g.more.label}</ModuleLink></div>}
            </div>
          ))}
          {groupFiltered && actions.state !== 'ready' && <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Les actions du module Risque humain portent sur toute l’organisation : elles ne sont pas listées avec un filtre de groupe.')}</p>}
        </div>
      )}
    </section>
  );
}
