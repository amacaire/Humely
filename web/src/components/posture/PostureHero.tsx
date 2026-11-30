"use client";

import { Cloud, GraduationCap, Gauge as GaugeIcon, Radar, ShieldCheck, type LucideIcon } from 'lucide-react';
import { Gauge } from '../risk/MaturityHero';
import { ReliabilityMeter } from '../risk/risk-ui';
import { CARD, Skeleton, TONE } from '../campaign-report/parts';
import { Movement, ModuleLink, Unavailable, type ModuleName } from './parts';
import { BAND_META, EVOLUTION_META, type Overview as RiskOverview } from '../../lib/risk';
import { PERIOD_LABEL, evolutionReading, measuredText } from '../../lib/risk-dashboard';
import { academyReading, sentinelReading, type AcademyPosture } from '../../lib/posture';
import { POSTURE_META, type Overview as SentinelOverview } from '../../lib/sentinel';
import { buildCards } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';
import { pct } from '../simulation-results/parts';
import { useT } from '../../lib/i18n';
import type { PostureKey } from '../../lib/posture';
import type { Source } from './use-posture-data';

/**
 * « Où en est la sécurité humaine ? » — answered in the first screen by ONE figure: the Human Risk module's maturity (the product's only score of human posture; this
 * page creates no second one), its band, how it moved over the chosen period and how far it can be trusted. The sentence under it is the server's own summary.
 * Beneath, the four modules each give THEIR measure — side by side, never averaged: a technical identity posture (Sentinel) and a click rate do not add up.
 */
export function PostureHero({ period, groupName, risk, simulation, academy, sentinel }: { period: PostureKey; groupName?: string; risk: Source<RiskOverview>; simulation: Source<ReportOverview>; academy: Source<AcademyPosture>; sentinel: Source<SentinelOverview> }) {
  const t = useT();
  return (
    <section id="synthese" aria-labelledby="synthese-title" className="scroll-mt-24 space-y-4">
      <MaturityPanel period={period} groupName={groupName} source={risk} />
      <h2 id="synthese-title" className="sr-only">{t('Les quatre modules en un coup d’œil')}</h2>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <li className="flex"><SimulationPillar source={simulation} /></li>
        <li className="flex"><AcademyPillar source={academy} /></li>
        <li className="flex"><RiskPillar source={risk} /></li>
        <li className="flex"><SentinelPillar source={sentinel} scoped={Boolean(groupName)} /></li>
      </ul>
    </section>
  );
}

function MaturityPanel({ period, groupName, source }: { period: PostureKey; groupName?: string; source: Source<RiskOverview> }) {
  const t = useT();
  if (source.state !== 'ready' || !source.data) {
    return source.state === 'loading'
      ? <div aria-busy="true" className={`${CARD} p-8`}><span className="sr-only">{t('Chargement de la maturité…')}</span><Skeleton className="h-4 w-48" /><Skeleton className="mt-4 h-14 w-56" /><Skeleton className="mt-5 h-4 w-3/5" /></div>
      : <Unavailable source={source} module="risk" />;
  }
  const overview = source.data;
  const maturity = overview.maturity;
  if (overview.suppressed || !maturity) {
    return (
      <div className={`${CARD} p-8`}>
        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t('Posture de sécurité humaine')}</p>
        <h2 className="mt-2 text-2xl font-bold text-slate-950 dark:text-slate-50">{overview.suppressed ? t('Résultats non affichés') : t('Pas encore de mesure')}</h2>
        <p className="mt-2 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">{overview.suppressed
          ? t('Trop peu de personnes mesurées dans ce périmètre pour afficher un résultat collectif sans désigner des individus. Choisissez un périmètre plus large.')
          : t('Aucune maturité ne peut encore être calculée : il faut des simulations reçues par les personnes concernées. Lancez une première campagne pour obtenir une mesure.')}</p>
        <div className="mt-3"><ModuleLink href="/campaigns/new">{t('Créer une campagne')}</ModuleLink></div>
      </div>
    );
  }
  const band = BAND_META[maturity.band];
  const BandIcon = band.icon;
  const key = period as keyof typeof PERIOD_LABEL;
  const evolution = evolutionReading(maturity, key);
  const tone = EVOLUTION_META[maturity.evolution].tone;
  const minGroupSize = overview.minGroupSize ?? 5;

  return (
    <div className={`${CARD} grid p-6 md:p-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-10`}>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{groupName ? t('Posture de sécurité humaine · {name}', { name: groupName }) : t('Posture de sécurité humaine')}</p>
        <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <p className="flex items-baseline gap-1.5"><span className="text-6xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-50">{maturity.value}</span><span className="text-lg font-medium text-slate-500 dark:text-slate-400">/ 100</span></p>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ring-1 ${band.chip}`}><BandIcon size={15} aria-hidden />{band.label}</span>
        </div>
        <p className={`mt-3 text-base font-semibold ${tone === 'good' ? TONE.good.text : tone === 'bad' ? TONE.watch.text : 'text-slate-700 dark:text-slate-200'}`}>{evolution.headline}</p>
        <p className="mt-0.5 text-sm leading-6 text-slate-600 dark:text-slate-300">{evolution.detail}</p>
        <Gauge value={maturity.value} previous={evolution.previous} band={maturity.band} periodLabel={PERIOD_LABEL[key]} />
        {overview.executiveSummary && <p className="mt-5 max-w-2xl border-t border-slate-100 pt-4 text-[15px] leading-7 text-slate-700 dark:border-slate-800 dark:text-slate-200">{overview.executiveSummary}</p>}
      </div>
      <div className="mt-6 min-w-0 border-t border-slate-100 pt-6 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0 dark:border-slate-800">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('Fiabilité de la mesure')}</p>
        <p className="mt-1.5"><ReliabilityMeter level={maturity.reliability.level} /></p>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{measuredText(overview.coverage, minGroupSize)}</p>
        <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Maturité = 100 − indice de risque du modèle {model}. Elle estime un risque comportemental observé, pas une certitude.', { model: overview.model.version })}</p>
        <div className="mt-2"><ModuleLink href="/risk">{t('Ouvrir Risque humain')}</ModuleLink></div>
      </div>
    </div>
  );
}

// ---- pillars --------------------------------------------------------------------------------------------------------------------------------------

/** One colour per module, so the four pillars are told apart at a glance (and always with their name and icon, never by colour alone). */
const PILLAR_COLOR: Record<ModuleName, { bar: string; tile: string }> = {
  simulation: { bar: 'bg-rose-500', tile: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  academy: { bar: 'bg-sky-500', tile: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  risk: { bar: 'bg-violet-500', tile: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  sentinel: { bar: 'bg-teal-500', tile: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300' },
};

function Pillar({ icon: Icon, name, module, source, href, hrefLabel, children }: { icon: LucideIcon; name: string; module: ModuleName; source: Pick<Source<unknown>, 'state' | 'retry'>; href: string; hrefLabel: string; children: React.ReactNode }) {
  const ready = source.state === 'ready';
  if (!ready) return <Unavailable source={source} module={module} className="w-full" />;
  const color = PILLAR_COLOR[module];
  return (
    <article aria-label={name} className={`${CARD} relative flex w-full flex-col overflow-hidden p-5 pt-6`}>
      <span aria-hidden className={`absolute inset-x-0 top-0 h-1.5 ${color.bar}`} />
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100"><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${color.tile}`}><Icon size={16} aria-hidden /></span>{name}</h3>
      <div className="mt-4 flex-1 space-y-3">{children}</div>
      <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800"><ModuleLink href={href}>{hrefLabel}</ModuleLink></div>
    </article>
  );
}

const Figure = ({ label, value, sub, children }: { label: string; value: React.ReactNode; sub?: string; children?: React.ReactNode }) => (
  <div>
    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
    <p className="text-2xl font-bold tabular-nums leading-tight text-slate-950 dark:text-slate-50">{value}</p>
    {sub && <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{sub}</p>}
    {children}
  </div>
);

function SimulationPillar({ source }: { source: Source<ReportOverview> }) {
  const t = useT();
  const overview = source.data;
  const cards = overview && overview.hasData && !overview.privacy?.suppressedGroup ? buildCards(overview) : null;
  return (
    <Pillar icon={ShieldCheck} name={t('Simulation')} module="simulation" source={source} href="/simulation/reports" hrefLabel={t('Résultats de simulation')}>
      {!cards || !overview ? <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{overview?.privacy?.suppressedGroup ? t('Résultats masqués : trop peu de personnes dans ce périmètre.') : t('Aucune simulation mesurée sur cette période.')}</p> : (
        <>
          {cards.filter((c) => c.key === 'report' || c.key === 'click').map((c) => (
            <Figure key={c.key} label={c.key === 'report' ? t('Signalement (bon réflexe)') : t('Clic sur le lien')} value={c.value === null ? '—' : pct(c.value)} sub={c.count !== null && c.base ? t('{count} sur {base} envois', { count: c.count, base: c.base }) : undefined}>
              {c.delta && <Movement delta={c.delta} />}
            </Figure>
          ))}
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{cards.find((c) => c.key === 'submission')?.state === 'unmeasured' ? t('Saisie d’identifiants : non mesurée.') : t('Saisie d’identifiants : {rate}', { rate: pct(cards.find((c) => c.key === 'submission')?.value ?? 0) })}</p>
        </>
      )}
    </Pillar>
  );
}

function AcademyPillar({ source }: { source: Source<AcademyPosture> }) {
  const t = useT();
  const r = source.data ? academyReading(source.data) : null;
  return (
    <Pillar icon={GraduationCap} name={t('Académie')} module="academy" source={source} href="/formations/reports" hrefLabel={t('Rapport de formation')}>
      {r && (
        r.population === 0 ? <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{t('Aucune personne active dans ce périmètre.')}</p> : (
          <>
            <Figure label={t('Personnes ayant terminé un cours')} value={r.coverage.rate === null ? '—' : pct(r.coverage.rate)} sub={t('{count} sur {base} personnes sur la période', { count: r.coverage.count, base: r.coverage.base })}>
              {r.delta ? <Movement delta={r.delta} /> : null}
            </Figure>
            <p className="text-sm leading-6 text-slate-700 dark:text-slate-200">{r.overdue > 0 ? t('{count, plural, one {# formation en retard} other {# formations en retard}}', { count: r.overdue }) : t('Aucune formation en retard.')}</p>
          </>
        )
      )}
    </Pillar>
  );
}

function RiskPillar({ source }: { source: Source<RiskOverview> }) {
  const t = useT();
  const o = source.data;
  const high = o?.distribution ? Math.round((o.distribution.percent.HIGH ?? 0) + (o.distribution.percent.VERY_HIGH ?? 0)) : null;
  return (
    <Pillar icon={GaugeIcon} name={t('Risque humain')} module="risk" source={source} href="/risk/actions" hrefLabel={t('Actions prioritaires')}>
      {o && (o.suppressed || !o.maturity ? <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{t('Aucune mesure collective affichable pour ce périmètre.')}</p> : (
        <>
          <Figure label={t('Personnes mesurées')} value={o.coverage.percent === null ? '—' : `${o.coverage.percent} %`} sub={o.coverage.measured !== null ? t('{count} sur {total} personnes', { count: o.coverage.measured, total: o.coverage.total }) : undefined} />
          {high !== null && <p className="text-sm leading-6 text-slate-700 dark:text-slate-200">{t('{percent} % des personnes mesurées présentent un niveau de risque élevé.', { percent: high })}</p>}
        </>
      ))}
    </Pillar>
  );
}

function SentinelPillar({ source, scoped }: { source: Source<SentinelOverview>; scoped: boolean }) {
  const t = useT();
  const r = source.data ? sentinelReading(source.data) : null;
  return (
    <Pillar icon={Radar} name={t('Sentinel')} module="sentinel" source={source} href="/sentinel" hrefLabel={t('Ouvrir Sentinel')}>
      {r && (r.state !== 'ready' ? (
        <p className="flex items-start gap-2 text-sm leading-6 text-slate-600 dark:text-slate-300"><Cloud size={15} aria-hidden className="mt-1 shrink-0 text-slate-400" />{r.state === 'not-connected' ? t('Aucun environnement connecté : les identités ne sont pas analysées.') : t('Aucune collecte n’a encore abouti : rien ne peut être dit des identités.')}</p>
      ) : (
        <>
          <Figure label={t('État des identités')} value={<span className="text-lg">{t(POSTURE_META[r.posture].title)}</span>} sub={r.mfa.rate !== null ? t('Couverture MFA vérifiable : {rate}{partial}', { rate: pct(r.mfa.rate), partial: r.mfa.partial ? t(' (partielle)') : '' }) : undefined} />
          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{scoped ? t('État actuel de tout l’environnement : non filtré par groupe ni par période.') : t('État actuel : non filtré par période.')}</p>
        </>
      ))}
    </Pillar>
  );
}
