"use client";

import { Flag, KeyRound, MousePointerClick, Info, type LucideIcon } from 'lucide-react';
import { CARD, SectionHeading, TONE, useGrown } from './parts';
import { reliabilityOf, wholePercent, type CampaignReport, type Indicator, type IndicatorKey, type SamplePolicy } from './report-model';
import { withPercent } from '../../lib/format-locale';
import { useT, type TFunction } from '../../lib/i18n';

const ICON: Record<IndicatorKey, LucideIcon> = { click: MousePointerClick, submission: KeyRound, report: Flag };

/** "29 %", but never "0 %" for a figure that is not zero: a few people out of many read "< 1 %". */
export function shown(indicator: Indicator): string {
  if (indicator.value === null) return '—';
  const whole = wholePercent(indicator.value);
  return indicator.count > 0 && whole === 0 ? '< 1' : String(whole);
}

export function ThresholdMeter({ indicator }: { indicator: Indicator }) {
  const grown = useGrown();
  const tone = TONE[indicator.tone];
  const value = indicator.value ?? 0;
  // Without the API's cutoffs (still loading) the figure is drawn alone: no tick, no judgement.
  const at = indicator.threshold === null ? null : indicator.threshold * 100;
  return (
    <div aria-hidden className="mt-5">
      <div className="relative h-2 rounded-full bg-slate-100 dark:bg-slate-800">
        <div className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${grown ? Math.max(value > 0 ? 1.5 : 0, value * 100) : 0}%`, background: tone.bar }} />
        {/* The cutoff: a tick that crosses the track, so the distance between the figure and the line reads at a glance. */}
        {at !== null && <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded bg-slate-500 dark:bg-slate-400" style={{ left: `${at}%` }} />}
      </div>
      <div className="relative mt-1.5 h-4 text-xs text-slate-500 dark:text-slate-400">
        {at !== null && <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.min(Math.max(at, 4), 96)}%` }}>{withPercent(Math.round(at))}</span>}
        <span className="absolute right-0">{withPercent(100)}</span>
      </div>
    </div>
  );
}

function statusLine(indicator: Indicator, t: TFunction): { text: string; tone: Indicator['tone'] } {
  if (indicator.state === 'unmeasured') return { text: t('Non mesurée'), tone: 'neutral' };
  // The cutoffs come from the API: until they are there, nothing is said about where the figure stands.
  if (indicator.threshold === null) return { text: '', tone: 'neutral' };
  const cutoff = withPercent(Math.round(indicator.threshold * 100));
  if (!indicator.judged) return { text: t('Échantillon trop réduit pour juger'), tone: 'neutral' };
  if (indicator.key === 'report') {
    if (indicator.state === 'none') return { text: t('Aucun signalement enregistré'), tone: 'watch' };
    return indicator.state === 'beyond' ? { text: t('Sous le minimum de {cutoff}', { cutoff }), tone: 'watch' } : { text: t('Au-dessus du minimum de {cutoff}', { cutoff }), tone: 'good' };
  }
  if (indicator.state === 'none') return { text: indicator.key === 'click' ? t('Aucun clic enregistré') : t('Aucune saisie enregistrée'), tone: 'good' };
  return indicator.state === 'beyond' ? { text: t('Au-dessus du repère de {cutoff}', { cutoff }), tone: indicator.tone } : { text: t('Sous le repère de {cutoff}', { cutoff }), tone: indicator.tone };
}

function Cell({ indicator, afterFailure, quiet }: { indicator: Indicator; afterFailure: number; quiet: boolean }) {
  const t = useT();
  const Icon = ICON[indicator.key];
  // When the whole sample is too small, one sentence above says so: the same line under each figure would only repeat it.
  const status = quiet && indicator.state !== 'unmeasured' ? { text: '', tone: 'neutral' as const } : statusLine(indicator, t);
  const StatusIcon = TONE[status.tone].icon;
  const TITLE: Record<IndicatorKey, string> = { click: t('Clic sur le lien'), submission: t('Saisie d’identifiants'), report: t('Signalement du message') };
  const unmeasured = indicator.state === 'unmeasured';

  const people = indicator.state === 'none'
    ? t('Aucune personne sur {base}', { base: indicator.base })
    : t('{count, plural, one {# personne} other {# personnes}} sur {base}', { count: indicator.count, base: indicator.base });

  return (
    <div className="min-w-0 p-6">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200"><Icon size={16} aria-hidden className="text-slate-400 dark:text-slate-500" />{TITLE[indicator.key]}</h3>
      <p className="mt-4 flex items-baseline gap-1 leading-none">
        <span className="text-5xl font-bold tracking-tight text-slate-950 dark:text-slate-50">{shown(indicator)}</span>
        {!unmeasured && <span className="text-2xl font-semibold text-slate-400 dark:text-slate-500">%</span>}
      </p>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{unmeasured ? t('Pas de page de saisie dans cette campagne') : people}</p>

      {unmeasured
        ? <div aria-hidden className="mt-5 h-2 rounded-full border border-dashed border-slate-300 dark:border-slate-600" />
        : <ThresholdMeter indicator={indicator} />}

      {status.text && <p className={`mt-3 flex items-start gap-1.5 text-sm font-medium ${TONE[status.tone].text}`}><StatusIcon size={15} aria-hidden className="mt-0.5 shrink-0" /><span>{status.text}</span></p>}
      <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
        {indicator.key === 'click' && t('Une personne qui clique plusieurs fois compte une fois.')}
        {indicator.key === 'submission' && (unmeasured ? t('Seuls le clic et le signalement sont mesurés. Ce n’est pas un 0 %.') : t('Identifiants saisis sur la page de simulation, parmi toutes les personnes ayant reçu le message.'))}
        {indicator.key === 'report' && (afterFailure > 0 ? t('{count, plural, one {Dont # après un clic ou une saisie : le message a bien été signalé, mais après l’erreur.} other {Dont # après un clic ou une saisie : les messages ont bien été signalés, mais après l’erreur.}}', { count: afterFailure }) : t('Part des personnes ayant signalé le message comme suspect.'))}
      </p>
    </div>
  );
}

/**
 * Three figures, one card, one denominator: the people who received the message. Each states where it stands against the vigilance cutoff Humely applies
 * (the same one the PDF uses). The open rate is not here: tracking pixels are unreliable, so it lives in the detail, flagged as an estimate.
 */
export function KeyIndicators({ report, indicators, policy }: { report: CampaignReport; indicators: Indicator[]; policy: SamplePolicy | null }) {
  const t = useT();
  const { kpis } = report;
  const reliability = policy ? reliabilityOf(kpis.sent, policy) : 'reliable';
  const tooSmall = reliability === 'insufficient';
  const description = tooSmall
    ? t('Parts des {count, plural, one {# personne} other {# personnes}} ayant reçu le message. Échantillon trop réduit : aucun repère n’est appliqué, les chiffres sont indicatifs.', { count: kpis.sent })
    : reliability === 'reliable'
    ? t('Parts des {count, plural, one {# personne} other {# personnes}} ayant reçu le message. Chaque personne compte une fois.', { count: kpis.sent })
    : t('Parts des {count, plural, one {# personne} other {# personnes}} ayant reçu le message. Échantillon réduit : lecture indicative.', { count: kpis.sent });
  const excluded = (report.excludedInteractions?.automated ?? 0) + (report.excludedInteractions?.late ?? 0) + (report.excludedInteractions?.afterReveal ?? 0);

  return (
    <section id="indicateurs" aria-labelledby="indicators-title" className="scroll-mt-36">
      <SectionHeading id="indicators-title" title={t('Les chiffres à retenir')} description={description} />
      <div className={`${CARD} grid divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-slate-800`}>
        {indicators.map((indicator) => <Cell key={indicator.key} indicator={indicator} quiet={tooSmall} afterFailure={indicator.key === 'report' ? kpis.reportedAfterFailureUnique ?? 0 : 0} />)}
      </div>
      {excluded > 0 && (
        <p className="mt-3 flex items-start gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Info size={15} aria-hidden className="mt-0.5 shrink-0" />
          <span>{t('{count, plural, one {# interaction a été écartée des chiffres} other {# interactions ont été écartées des chiffres}} (robots de messagerie, réactions hors période).', { count: excluded })} <a href="#detail" className="font-medium text-violet-700 underline underline-offset-2 hover:text-violet-900 dark:text-violet-300">{t('Voir le détail')}</a></span>
        </p>
      )}
    </section>
  );
}
