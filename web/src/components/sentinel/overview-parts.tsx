"use client";

import { ArrowRight, ChevronRight, Server } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { connectionHealth, CONTROL_META, dateTime, POLICY_LABEL, POSTURE_META, rateLabel, RECOMMENDATION_STATUS_LABEL, SEVERITY_META, type Metrics, type Overview } from '../../lib/sentinel';
import { ago } from '../../lib/sentinel-agents';
import { controlTally, headline, POSTURE_TONE, SEVERITY_BAR, severityParts, type LimitItem, type limitGroups, type Tone, type topicView } from '../../lib/sentinel-overview';
import { MicrosoftLogo } from '../integrations/provider-logos';
import { surface } from '../training-report/report-parts';
import { filledButton, StateChip } from './connection-parts';

// The pieces of the Sentinel overview. Same vocabulary as the Académie report (surface, figure band, dot chips) and the connections page.
export const label = 'text-[13px] font-medium text-slate-600 dark:text-slate-400';
export const caption = 'text-[13px] leading-5 text-slate-600 dark:text-slate-400';
export const link = 'rounded-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300';
const figure = 'font-semibold tabular-nums tracking-tight text-slate-950 dark:text-slate-50';
const n = (value: number) => value.toLocaleString('fr-FR');
const s = (value: number) => (value > 1 ? 's' : '');

type OverviewConnection = Overview['connections'][number];
const HEALTH_TONE: Record<string, Tone> = { violet: 'violet', rose: 'rose', slate: 'slate', amber: 'amber', emerald: 'emerald', sky: 'violet', orange: 'amber' };

/** A directory in a line: what it is, and how fresh what Sentinel knows of it is. Opens its card on the connections page. */
function SourceItem({ connection, now }: { connection: OverviewConnection; now: number }) {
  const health = connectionHealth(connection);
  return (
    <li className="min-w-0">
      <Link href={`/sentinel/connections#annuaire-${connection.id}`} className="group flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
        <span aria-hidden className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${connection.kind === 'ENTRA' ? 'bg-blue-50 dark:bg-blue-500/15' : 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'}`}>{connection.kind === 'ENTRA' ? <MicrosoftLogo size={13} /> : <Server size={14} />}</span>
        <span className="min-w-0">
          <span className="block max-w-56 truncate text-[13px] font-semibold text-slate-900 group-hover:underline dark:text-slate-100" title={connection.label}>{connection.label}</span>
          <span className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400"><span aria-hidden className={`size-1.5 shrink-0 rounded-full ${{ emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500', violet: 'bg-violet-500', slate: 'bg-slate-400' }[HEALTH_TONE[health.tone] ?? 'slate']}`} />{health.label}{connection.lastSuccessAt && health.label !== 'Jamais collecté' ? ` · ${ago(connection.lastSuccessAt, now)}` : ''}</span>
        </span>
      </Link>
    </li>
  );
}

export function Sources({ connections, now }: { connections: OverviewConnection[]; now: number }) {
  // The directories that need someone first: a failed or stale source changes what the figures above are worth.
  const rank = (c: OverviewConnection) => ({ rose: 0, amber: 1, slate: 2, violet: 3, emerald: 4 }[HEALTH_TONE[connectionHealth(c).tone] ?? 'slate'] ?? 5);
  const ordered = [...connections].sort((a, b) => rank(a) - rank(b));
  const [all, setAll] = useState(false);
  const shown = all ? ordered : ordered.slice(0, 4);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <p className={label}>Données de</p>
      <ul className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">{shown.map((c) => <SourceItem key={c.id} connection={c} now={now} />)}</ul>
      {ordered.length > 4 && <button type="button" onClick={() => setAll(!all)} className={`${link} text-[13px]`}>{all ? 'Moins' : `et ${ordered.length - 4} autre${s(ordered.length - 4)}`}</button>}
    </div>
  );
}

/**
 * The state of the organisation, in one panel: what is open (the counts behind the posture, by severity), what the controls could conclude, and where the data
 * comes from. Nothing here is a score: the posture is the API's, the sentence only names its counts.
 */
export function PostureBand({ metrics: m, computedAt, connections, now }: { metrics: Metrics; computedAt: string | null; connections: OverviewConnection[]; now: number }) {
  const posture = POSTURE_META[m.posture];
  const { total, parts } = severityParts(m.findings.open);
  const tally = controlTally(m.controls);
  const excepted = m.findings.excepted ?? 0;
  return (
    <section aria-labelledby="sentinel-state" className={surface}>
      <div className="grid divide-y divide-slate-200 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0 dark:divide-slate-800">
        <div className="min-w-0 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><StateChip tone={POSTURE_TONE[m.posture]} label={posture.title} />{computedAt && <span className="text-xs text-slate-500 dark:text-slate-400">Analyse du {dateTime(computedAt)}</span>}</div>
          <h3 id="sentinel-state" className={`${figure} mt-3 text-2xl leading-tight sm:text-[1.75rem]`}>{headline(m)}</h3>
          {(m.posture === 'INCOMPLETE' || m.posture === 'NO_MAJOR_RISK_DETECTED') && <p className={`${caption} mt-1.5 max-w-xl`}>{posture.text}</p>}
          <p className={`${caption} mt-5`}><strong className="font-semibold text-slate-950 dark:text-slate-50">{n(total)}</strong> constat{s(total)} ouvert{s(total)} au total, par sévérité</p>
          <div aria-hidden className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">{parts.filter((p) => p.count > 0).map((p) => <span key={p.severity} className={`h-full ${SEVERITY_BAR[p.severity]}`} style={{ width: `${p.share * 100}%` }} />)}</div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
            {parts.map((p) => (
              <li key={p.severity}>
                <Link href={`/sentinel/findings?severity=${p.severity}`} className={`flex min-h-8 items-center gap-2 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 ${p.count === 0 ? 'text-slate-500 dark:text-slate-500' : 'text-slate-700 dark:text-slate-300'}`}>
                  <span aria-hidden className={`size-2.5 rounded-full ${p.count === 0 ? 'bg-slate-200 dark:bg-slate-700' : SEVERITY_BAR[p.severity]}`} />{SEVERITY_META[p.severity].label}<strong className={`font-semibold tabular-nums ${p.count === 0 ? '' : 'text-slate-950 dark:text-slate-50'}`}>{n(p.count)}</strong>
                </Link>
              </li>
            ))}
          </ul>
          {(excepted > 0 || m.findings.notVerifiable > 0) && (
            <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">
              {excepted > 0 && <>Non comptés : {excepted} sous exception documentée, avec justification et date de fin. </>}
              {m.findings.notVerifiable > 0 && <><Link href="/sentinel/findings?state=NOT_VERIFIABLE" className={link}>{m.findings.notVerifiable} devenu{s(m.findings.notVerifiable)} non vérifiable{s(m.findings.notVerifiable)}</Link> : ni confirmé{s(m.findings.notVerifiable)}, ni résolu{s(m.findings.notVerifiable)}.</>}
            </p>
          )}
        </div>
        <div className="min-w-0 p-5 sm:p-6">
          <p className={label}>Contrôles ayant pu conclure</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2"><span className={`${figure} text-4xl`}>{n(tally.concluded)}</span><span className="text-sm text-slate-600 dark:text-slate-400">sur {n(tally.total)}</span></p>
          <div aria-hidden className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {tally.risk > 0 && <span className="h-full bg-rose-500" style={{ width: `${(100 * tally.risk) / Math.max(tally.total, 1)}%` }} />}
            {tally.pass > 0 && <span className="h-full bg-emerald-500" style={{ width: `${(100 * tally.pass) / Math.max(tally.total, 1)}%` }} />}
            {tally.inconclusive > 0 && <span className="h-full bg-[repeating-linear-gradient(135deg,var(--color-slate-300)_0_3px,transparent_3px_6px)] dark:bg-[repeating-linear-gradient(135deg,var(--color-slate-600)_0_3px,transparent_3px_6px)]" style={{ width: `${(100 * tally.inconclusive) / Math.max(tally.total, 1)}%` }} />}
          </div>
          <ul className="mt-3 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
            <li className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full bg-rose-500" />Risque détecté<strong className="ml-auto font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(tally.risk)}</strong></li>
            <li className="flex items-center gap-2" title={CONTROL_META.PASS.help}><span aria-hidden className="size-2.5 rounded-full bg-emerald-500" />Satisfaisant<strong className="ml-auto font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(tally.pass)}</strong></li>
            <li className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full border border-slate-400 dark:border-slate-500" />{tally.inconclusive > 0 ? <a href="#sentinel-limits" className={`${link} font-medium`}>Sans conclusion</a> : 'Sans conclusion'}<strong className="ml-auto font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(tally.inconclusive)}</strong></li>
          </ul>
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Un contrôle satisfaisant n’a rien observé sur les données lues. Ce n’est pas une preuve de sécurité.</p>
        </div>
      </div>
      <div className="border-t border-slate-200 px-5 py-3.5 sm:px-6 dark:border-slate-800"><Sources connections={connections} now={now} /></div>
    </section>
  );
}

/** The recommendations to start with, in the API's processing order. Each opens its own steps on the recommendations page. */
export function PriorityList({ items, total }: { items: Overview['topRecommendations']; total: number | null }) {
  return (
    <ol className={`${surface} divide-y divide-slate-100 overflow-hidden dark:divide-slate-800`}>
      {items.map((r, index) => (
        <li key={r.key}>
          <Link href={`/sentinel/recommendations#${r.key}`} className="group relative grid gap-x-5 gap-y-2 px-5 py-4 outline-none hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 sm:grid-cols-[2rem_minmax(0,1fr)_auto] sm:px-6 dark:hover:bg-slate-800/50 dark:focus-visible:bg-slate-800/50">
            <ChevronRight size={16} aria-hidden className="absolute right-4 top-1/2 hidden -translate-y-1/2 text-slate-400 sm:block" />
            <span aria-hidden className="hidden pt-0.5 text-lg font-semibold tabular-nums leading-6 text-slate-400 sm:block dark:text-slate-500">{index + 1}</span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold leading-6 text-slate-950 group-hover:underline dark:text-slate-50"><span className="sr-only">{index + 1}. </span>{r.title}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{r.risk}</span>
            </span>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-600 sm:w-56 sm:flex-col sm:items-end sm:gap-y-0.5 sm:pr-6 sm:text-right dark:text-slate-400">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${{ CRITICAL: 'text-rose-700 dark:text-rose-300', HIGH: 'text-orange-700 dark:text-orange-300', MEDIUM: 'text-amber-800 dark:text-amber-300', LOW: 'text-sky-800 dark:text-sky-300', INFO: 'text-slate-600 dark:text-slate-400' }[r.maxSeverity]}`}><span aria-hidden className={`size-2 rounded-full ${SEVERITY_BAR[r.maxSeverity]}`} />{SEVERITY_META[r.maxSeverity].label}</span>
              <span className="tabular-nums"><strong className="font-semibold text-slate-900 dark:text-slate-100">{r.affected}</strong> concerné{s(r.affected)}{r.privilegedAffected > 0 ? `, dont ${r.privilegedAffected} privilégié${s(r.privilegedAffected)}` : ''}</span>
              <span>Effort {r.effort.toLowerCase()}{r.status !== 'OPEN' ? ` · ${RECOMMENDATION_STATUS_LABEL[r.status]}` : ''}</span>
            </span>
          </Link>
        </li>
      ))}
      <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-slate-50/60 px-5 py-3 text-xs leading-5 text-slate-600 sm:px-6 dark:bg-slate-800/30 dark:text-slate-400">
        <span className="max-w-xl">Ordre fondé sur la sévérité, les comptes privilégiés et le nombre de comptes concernés : un ordre de traitement, pas un score de risque.</span>
        <Link href="/sentinel/recommendations" className={`${link} inline-flex min-h-8 items-center gap-1 text-[13px]`}>{total !== null && total > items.length ? `Les ${total} recommandations` : 'Toutes les recommandations'}<ArrowRight size={14} aria-hidden /></Link>
      </li>
    </ol>
  );
}

/** A definition from the API, shown as it is. */
export function Definition({ definition }: { definition?: { formula: string; population: string } }) {
  if (!definition) return null;
  return (
    <details className="group mt-4 text-xs leading-5 text-slate-600 dark:text-slate-400">
      <summary className={`${link} w-fit cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden`}>Comment c’est calculé</summary>
      <p className="mt-1.5">{definition.formula}</p>
      <p className="mt-1">{definition.population}</p>
    </details>
  );
}

/** A bar split in parts, each with its legend line; a part with a link opens the matching list. */
export function SplitBar({ parts, total }: { parts: Array<{ key: string; label: string; count: number; bar: string; href?: string }>; total: number }) {
  return (
    <>
      <div aria-hidden className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">{parts.filter((p) => p.count > 0).map((p) => <span key={p.key} className={`h-full ${p.bar}`} style={{ width: `${(100 * p.count) / Math.max(total, 1)}%` }} />)}</div>
      <ul className="mt-3 space-y-1 text-[13px] text-slate-700 dark:text-slate-300">
        {parts.map((p) => {
          const body = <><span aria-hidden className={`size-2.5 shrink-0 rounded-full ${p.bar}`} /><span className="min-w-0">{p.label}</span><strong className="ml-auto font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(p.count)}</strong></>;
          return <li key={p.key}>{p.href && p.count > 0 ? <Link href={p.href} className="flex min-h-7 items-center gap-2 rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400">{body}</Link> : <span className="flex min-h-7 items-center gap-2">{body}</span>}</li>;
        })}
      </ul>
    </>
  );
}

/** What one topic's controls found, as precise links: each line opens exactly the findings it counts. */
function TopicControls({ view, loading, failed, retry }: { view: ReturnType<typeof topicView> | null; loading: boolean; failed: boolean; retry: () => void }) {
  const [more, setMore] = useState(false);
  if (failed) return <p className={caption}>Le détail des contrôles n’a pas pu se charger. <button type="button" onClick={retry} className={link}>Réessayer</button></p>;
  if (loading || !view) return <div role="status" aria-label="Chargement" className="h-28 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;
  const shown = more ? view.risks : view.risks.slice(0, 5);
  return (
    <div>
      <p className={label}>{view.risks.length > 0 ? `${view.risks.length} contrôle${s(view.risks.length)} en risque` : view.pass.length === 0 ? 'Aucun contrôle de ce sujet n’a pu conclure' : 'Aucun risque observé par les contrôles qui ont pu conclure'}</p>
      {view.risks.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {shown.map((r) => (
            <li key={r.ruleId}>
              <Link href={`/sentinel/findings?ruleId=${encodeURIComponent(r.ruleId)}`} className="group flex min-h-11 items-center gap-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
                <span className="min-w-0 grow"><span className="block text-sm leading-5 text-slate-800 group-hover:underline dark:text-slate-200">{r.name}</span>{r.scopes.length > 1 && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.scopes.join(', ')}</span>}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(r.affected)}</span>
                <ChevronRight size={15} aria-hidden className="shrink-0 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {view.risks.length > 5 && <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`${link} mt-1 min-h-8 text-[13px]`}>{more ? 'Voir moins' : `Voir les ${view.risks.length - 5} autres`}</button>}
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        {view.pass.length > 0 && <span title={view.pass.map((p) => `${p.name}${p.scope ? ` (${p.scope})` : ''}`).join('\n')}>{view.pass.length} satisfaisant{s(view.pass.length)}</span>}
        {view.inconclusive > 0 && <a href="#sentinel-limits" className={`${link} font-medium`}>{view.inconclusive} sans conclusion</a>}
      </p>
    </div>
  );
}

/** One topic: what the indicator says on the left, what the controls found on the right. */
export function TopicRow({ id, title, children, view, loading, failed, retry }: { id: string; title: string; children: ReactNode; view: ReturnType<typeof topicView> | null; loading: boolean; failed: boolean; retry: () => void }) {
  return (
    <section aria-labelledby={id} className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-10">
      <div className="min-w-0">
        <h4 id={id} className="text-base font-semibold text-slate-950 dark:text-slate-50">{title}</h4>
        {children}
      </div>
      <div className="min-w-0 lg:pt-1"><TopicControls view={view} loading={loading} failed={failed} retry={retry} /></div>
    </section>
  );
}

export function Figure({ value, children, tone }: { value: ReactNode; children: ReactNode; tone?: 'muted' }) {
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className={`${figure} text-4xl ${tone === 'muted' ? '!text-slate-400 dark:!text-slate-500' : ''}`}>{value}</span>
      <span className="max-w-xs text-sm leading-5 text-slate-600 dark:text-slate-400">{children}</span>
    </p>
  );
}

export function MfaTopic({ m, connections, definition }: { m: Metrics; connections: OverviewConnection[]; definition?: { formula: string; population: string } }) {
  const hasEntra = connections.some((c) => c.kind === 'ENTRA');
  const hasAd = connections.some((c) => c.kind === 'AD');
  const names = new Map(connections.map((c) => [c.id, c.label]));
  const known = m.mfa.rate !== null;
  return (
    <>
      {!hasEntra ? <Figure value="—" tone="muted">Aucune source cloud connectée : Active Directory ne permet pas de vérifier la MFA.</Figure> : (
        <>
          <Figure value={rateLabel(m.mfa.rate)} tone={known ? undefined : 'muted'}>{known ? `des ${n(m.mfa.evaluable)} comptes cloud actifs dont l’état est connu ont une méthode enregistrée` : 'Le rapport Microsoft des méthodes n’est pas lisible : aucun compte n’est évaluable.'}</Figure>
          {/* An unreadable report says nothing of who has a method: no "0 registered", only the accounts whose state is unknown. */}
          <SplitBar total={m.mfa.population} parts={known ? [
            { key: 'reg', label: 'Méthode enregistrée', count: m.mfa.registered, bar: 'bg-emerald-500' },
            { key: 'not', label: 'Aucune méthode enregistrée', count: m.mfa.notRegistered, bar: 'bg-rose-500', href: '/sentinel/identities?source=ENTRA&mfa=NOT_REGISTERED&enabled=true' },
            { key: 'unk', label: 'État inconnu, exclu du taux', count: m.mfa.unknown, bar: 'bg-slate-300 dark:bg-slate-600' },
          ] : [{ key: 'unk', label: 'Comptes cloud actifs à l’état inconnu', count: m.mfa.unknown, bar: 'bg-slate-300 dark:bg-slate-600' }]} />
          <div className="mt-4 space-y-1.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
            {m.mfa.policy.map((p) => <p key={p.connectionId}><span className="font-semibold text-slate-900 dark:text-slate-100">{m.mfa.policy.length > 1 ? `Exigence, ${names.get(p.connectionId) ?? 'tenant'}` : 'Exigence'} :</span> {POLICY_LABEL[p.state]}.</p>)}
            <p className="text-xs text-slate-500 dark:text-slate-400">Enregistrer une méthode n’est pas l’exiger, et une politique ne prouve pas la couverture de chaque compte.</p>
          </div>
        </>
      )}
      {hasAd && <p className="mt-3 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-900 dark:text-slate-100">{n(m.mfa.localNotVerifiable)} compte{s(m.mfa.localNotVerifiable)} AD actif{s(m.mfa.localNotVerifiable)}</span> : MFA non vérifiable, elle dépend de vos VPN, RADIUS ou fournisseurs d’identité.</p>}
      <Definition definition={definition} />
    </>
  );
}

export function PrivilegeTopic({ m, definition }: { m: Metrics; definition?: { formula: string; population: string } }) {
  const p = m.privileged;
  return (
    <>
      <Figure value={n(p.atRisk)}>{p.identified === 0 ? 'Aucun compte privilégié observé dans les données lues.' : `compte${s(p.atRisk)} privilégié${s(p.atRisk)} sur ${n(p.identified)} porte${p.atRisk > 1 ? 'nt' : ''} un constat de sévérité moyenne ou plus`}</Figure>
      {p.identified > 0 && <SplitBar total={p.identified} parts={[{ key: 'risk', label: 'Avec un constat moyen ou plus', count: p.atRisk, bar: 'bg-orange-500' }, { key: 'rest', label: 'Sans constat de ce niveau', count: Math.max(p.identified - p.atRisk, 0), bar: 'bg-slate-300 dark:bg-slate-600' }]} />}
      <p className="mt-4 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{n(p.cloud)} cloud, {n(p.local)} locaux{p.cloud + p.local > p.identified ? ' : une personne confirmée dans les deux annuaires compte une fois' : ''}. {p.insufficientlyVerifiable > 0 ? `${n(p.insufficientlyVerifiable)} insuffisamment vérifiable${s(p.insufficientlyVerifiable)} (MFA inconnue ou non vérifiable).` : ''}</p>
      <Link href="/sentinel/privileged" className={`${link} mt-2 inline-flex min-h-8 items-center gap-1 text-[13px]`}>Voir les comptes privilégiés<ArrowRight size={14} aria-hidden /></Link>
      <Definition definition={definition} />
    </>
  );
}

export function HygieneTopic({ m, definition }: { m: Metrics; definition?: { formula: string; population: string } }) {
  const h = m.hygiene;
  return (
    <>
      <Figure value={n(h.inactive)}>compte{s(h.inactive)} inactif{s(h.inactive)} depuis plus de {m.thresholds.inactivityDays} jours</Figure>
      <ul className="mt-4 space-y-1.5 text-[13px] text-slate-700 dark:text-slate-300">
        <li className="flex items-baseline gap-2">Comptes désactivés encore privilégiés<strong className="ml-auto font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(h.disabledInSensitiveGroups)}</strong></li>
        <li className="flex items-baseline gap-2">Comptes de service suspectés, à examiner<strong className="ml-auto font-semibold tabular-nums text-slate-950 dark:text-slate-50">{n(h.serviceAccountsToReview)}</strong></li>
      </ul>
      <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Un compte sans date de dernière activité n’est pas compté comme inactif : il est indéterminé.</p>
      <Definition definition={definition} />
    </>
  );
}

export function HybridTopic({ m, definition }: { m: Metrics; definition?: { formula: string; population: string } }) {
  const c = m.coverage;
  return (
    <>
      <Figure value={n(m.hygiene.hybridInconsistencies)}>incohérence{s(m.hygiene.hybridInconsistencies)} entre comptes cloud et locaux</Figure>
      <SplitBar total={c.hybridConfirmed + c.hybridProbable + c.hybridAmbiguous} parts={[{ key: 'c', label: 'Correspondances confirmées', count: c.hybridConfirmed, bar: 'bg-emerald-500' }, { key: 'p', label: 'Probables, à confirmer', count: c.hybridProbable, bar: 'bg-sky-400' }, { key: 'a', label: 'Ambiguës', count: c.hybridAmbiguous, bar: 'bg-amber-400' }]} />
      <Link href="/sentinel/correlations" className={`${link} mt-2 inline-flex min-h-8 items-center gap-1 text-[13px]`}>Voir les corrélations<ArrowRight size={14} aria-hidden /></Link>
      <Definition definition={definition} />
    </>
  );
}

/** What could not be verified, grouped by what would unblock it, then what Sentinel never looks at. Neither a risk nor a proof of safety. */
export function Limits({ groups, collectionRisks, adUncovered }: { groups: ReturnType<typeof limitGroups>; collectionRisks: Array<{ ruleId: string; name: string; affected: number }>; adUncovered: string[] }) {
  const items = (list: LimitItem[]) => (
    <ul className="mt-2 divide-y divide-slate-100 text-[13px] dark:divide-slate-800">
      {list.map((i) => <li key={i.key} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2"><span className="min-w-0 text-slate-800 dark:text-slate-200">{i.name}{i.detail && <span className="block text-xs text-slate-500 dark:text-slate-400">{i.detail}</span>}</span><span className="text-xs text-slate-500 dark:text-slate-400">{i.scope}{i.undetermined ? ` · ${n(i.undetermined)} compte${s(i.undetermined)} non évalué${s(i.undetermined)}` : ''}</span></li>)}
    </ul>
  );
  return (
    <div className={`${surface} divide-y divide-slate-200 dark:divide-slate-800`}>
      {collectionRisks.length > 0 && (
        <div className="p-5 sm:p-6">
          <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">Collecte à rétablir</h4>
          <p className={`${caption} mt-1 max-w-2xl`}>Un contrôle de collecte a observé une source en retard ou une donnée absente.</p>
          <ul className="mt-2 text-[13px]">{collectionRisks.map((r) => <li key={r.ruleId}><Link href={`/sentinel/findings?ruleId=${encodeURIComponent(r.ruleId)}`} className="flex min-h-10 items-center gap-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400"><span className="grow text-slate-800 dark:text-slate-200">{r.name}</span><strong className="tabular-nums">{r.affected}</strong><ChevronRight size={15} aria-hidden className="text-slate-400" /></Link></li>)}</ul>
        </div>
      )}
      {groups.map((g) => (
        <details key={g.reason} className="group p-5 sm:p-6" open={groups.length <= 2}>
          <summary className="flex cursor-pointer list-none items-start gap-3 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 grow">
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-50">{g.title}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">{g.items.length} contrôle{s(g.items.length)}</span></span>
              <span className={`${caption} mt-1 block max-w-2xl`}>{g.text}</span>
            </span>
            <ChevronRight size={16} aria-hidden className="mt-0.5 shrink-0 text-slate-400 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
          </summary>
          {items(g.items)}
          {g.fix === 'connections' && <Link href="/sentinel/connections" className={`${link} mt-2 inline-flex min-h-8 items-center gap-1 text-[13px]`}>Ouvrir les connexions<ArrowRight size={14} aria-hidden /></Link>}
        </details>
      ))}
      {adUncovered.length > 0 && (
        <details className="group p-5 sm:p-6">
          <summary className="flex cursor-pointer list-none items-start gap-3 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 grow"><span className="block text-sm font-semibold text-slate-950 dark:text-slate-50">Hors du périmètre de Sentinel dans Active Directory</span><span className={`${caption} mt-1 block max-w-2xl`}>Sentinel vérifie les comptes et les groupes sensibles. Aucun constat sur les sujets suivants ne veut pas dire qu’ils sont sûrs : un audit dédié reste nécessaire.</span></span>
            <ChevronRight size={16} aria-hidden className="mt-0.5 shrink-0 text-slate-400 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-slate-700 dark:text-slate-300">{adUncovered.map((a) => <li key={a}>{a}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

const TOPICS = [
  ['Double authentification (MFA)', 'Qui a une méthode enregistrée, et si une politique l’exige.'],
  ['Comptes privilégiés', 'Rôles d’annuaire et groupes sensibles, avec leurs faiblesses.'],
  ['Hygiène des comptes', 'Comptes inactifs, indicateurs dangereux, comptes de service.'],
  ['Cohérence cloud et local', 'Un même compte dans Microsoft 365 et Active Directory.'],
] as const;

/** Before any data: what Sentinel will check (its four rule categories), and the one step that unlocks it. */
export function BeforeData({ connections, canManage, now }: { connections: OverviewConnection[]; canManage: boolean; now: number }) {
  const none = connections.length === 0;
  return (
    <section aria-labelledby="sentinel-start" className={`${surface} grid divide-y divide-slate-200 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0 dark:divide-slate-800`}>
      <div className="min-w-0 p-6 sm:p-8">
        <StateChip tone="slate" label={none ? 'Aucun annuaire connecté' : 'En attente de la première collecte'} />
        <h3 id="sentinel-start" className={`${figure} mt-4 text-2xl leading-tight`}>{none ? 'Connectez un annuaire pour obtenir une première analyse' : 'Rien ne peut encore être dit de vos comptes'}</h3>
        <p className={`${caption} mt-2 max-w-lg`}>{none ? 'Sentinel lit Microsoft 365 ou Active Directory en lecture seule, sans rien modifier, puis contrôle la sécurité de chaque compte.' : 'Aucune collecte n’a encore abouti : aucun contrôle n’a pu s’exécuter. L’analyse apparaîtra ici dès la première collecte réussie.'}</p>
        {!none && <div className="mt-5"><Sources connections={connections} now={now} /></div>}
        {canManage ? <Link href="/sentinel/connections" className={`${filledButton} mt-6`}>{none ? 'Connecter un annuaire' : 'Ouvrir les connexions'}<ArrowRight size={15} aria-hidden /></Link> : <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">La connexion demande le droit de gérer les environnements Sentinel.</p>}
      </div>
      <div className="min-w-0 p-6 sm:p-8">
        <p className={label}>Ce que Sentinel vérifiera</p>
        <ol className="mt-3 space-y-4">{TOPICS.map(([title, text], i) => <li key={title} className="flex gap-3"><span aria-hidden className="w-5 shrink-0 text-sm font-semibold tabular-nums text-slate-400">{i + 1}</span><span><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span><span className={caption}>{text}</span></span></li>)}</ol>
      </div>
    </section>
  );
}
