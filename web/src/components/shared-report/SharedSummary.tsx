"use client";

import { AlertTriangle, Flag, Info, KeyRound, MousePointerClick, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react';
import { ThresholdMeter, shown } from '../campaign-report/KeyIndicators';
import { CARD, TONE } from '../campaign-report/parts';
import { verdictView, wholePercent, type Indicator, type IndicatorKey, type PositiveFact, type Tone } from '../campaign-report/report-model';
import { withPercent } from '../../lib/format-locale';
import { useT, type TFunction } from '../../lib/i18n';
import { headlineOf, readingOf, type Headline, type Reading, type SharedResults } from './shared-model';

const FIGURE_ICON: Record<IndicatorKey, LucideIcon> = { click: MousePointerClick, submission: KeyRound, report: Flag };
const HEADLINE_TONE: Record<Headline, Tone> = { good: 'good', mixed: 'watch', watch: 'watch', alert: 'alert', indicative: 'neutral' };
const HEADLINE_ICON: Record<Headline, LucideIcon> = { good: ShieldCheck, mixed: Info, watch: AlertTriangle, alert: ShieldAlert, indicative: Info };

/** The interpretation, in plain sentences, from the states the figures below carry. Proportionate: it never says more than the cutoffs allow it to. */
function interpretation(t: TFunction, reading: Reading, submitted: number): string {
  const risky = reading.clicks === 'many' || reading.credentials === 'some';
  const clicks = reading.clicks === 'many' ? t('Une proportion importante de collaborateurs a cliqué sur le lien du faux message.')
    : reading.clicks === 'few' ? t('Peu de collaborateurs ont cliqué sur le lien du faux message.')
      : t('Aucun collaborateur n’a cliqué sur le lien du faux message.');
  const credentials = reading.credentials === 'some'
    ? t('{count, plural, one {# collaborateur est allé jusqu’à saisir des identifiants sur la page de simulation.} other {# collaborateurs sont allés jusqu’à saisir des identifiants sur la page de simulation.}}', { count: submitted })
    : reading.credentials === 'none' ? t('Aucune saisie d’identifiants n’a été enregistrée.') : '';
  const reports = reading.reports === 'good' ? (risky ? t('Le signalement est en revanche un réflexe bien présent.') : t('Le signalement est un réflexe bien présent.'))
    : reading.reports === 'low' ? t('Le signalement reste un réflexe à renforcer.')
      : t('Aucun collaborateur n’a signalé le message.');
  return [clicks, credentials, reports].filter(Boolean).join(' ');
}

function Figure({ indicator, quiet }: { indicator: Indicator; quiet: boolean }) {
  const t = useT();
  const Icon = FIGURE_ICON[indicator.key];
  const unmeasured = indicator.state === 'unmeasured';

  const title = indicator.key === 'click' ? t('Ont cliqué sur le lien') : indicator.key === 'submission' ? t('Ont saisi des identifiants') : t('Ont signalé le message');
  const definition = indicator.key === 'click' ? t('Part des collaborateurs ayant cliqué au moins une fois sur le lien du faux message.')
    : indicator.key === 'submission' ? t('Part des collaborateurs ayant validé le formulaire de la page de simulation.')
      : t('Part des collaborateurs ayant signalé le message comme suspect, y compris après un clic.');

  let status = '';
  let tone: Tone = 'neutral';
  if (unmeasured) status = t('Non mesuré : cette campagne n’avait pas de page de saisie.');
  else if (!indicator.judged) status = quiet ? '' : t('Échantillon trop réduit pour juger');
  else if (indicator.threshold !== null) {
    const cutoff = withPercent(wholePercent(indicator.threshold));
    tone = indicator.tone;
    if (indicator.direction === 'min') status = indicator.state === 'within' ? t('Au-dessus du minimum attendu de {cutoff}', { cutoff }) : indicator.state === 'none' ? t('Aucun signalement enregistré') : t('Sous le minimum attendu de {cutoff}', { cutoff });
    else if (indicator.state === 'none') status = indicator.key === 'click' ? t('Aucun clic enregistré') : t('Aucune saisie enregistrée');
    else status = indicator.state === 'beyond' ? t('Au-dessus du repère de {cutoff}', { cutoff }) : t('Sous le repère de {cutoff}', { cutoff });
  }
  const StatusIcon = TONE[tone].icon;

  return (
    <div className="min-w-0 p-6 sm:p-8">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Icon size={16} aria-hidden className="text-slate-400" />{title}</h3>
      <p className="mt-4 flex items-baseline gap-1 leading-none">
        <span className="text-5xl font-bold tracking-tight text-slate-950">{shown(indicator)}</span>
        {!unmeasured && <span className="text-2xl font-semibold text-slate-400">%</span>}
      </p>
      <p className="mt-2 text-sm text-slate-600">
        {unmeasured ? t('Pas de page de saisie dans cette campagne') : indicator.state === 'none'
          ? t('Aucun collaborateur sur {base}', { base: indicator.base })
          : t('{count, plural, one {# collaborateur} other {# collaborateurs}} sur {base}', { count: indicator.count, base: indicator.base })}
      </p>
      {unmeasured
        ? <div aria-hidden className="mt-5 h-2 rounded-full border border-dashed border-slate-300" />
        : <ThresholdMeter indicator={indicator} />}
      {status && <p className={`mt-3 flex items-start gap-1.5 text-sm font-medium ${TONE[tone].text}`}><StatusIcon size={15} aria-hidden className="mt-0.5 shrink-0" /><span>{status}</span></p>}
      <p className="mt-2 text-sm leading-6 text-slate-500">{definition}</p>
    </div>
  );
}

/**
 * The executive summary: the answer first (one honest headline and its reading in words), then the three figures that carry it — each explained, each placed against its
 * cutoff. The awareness score, a Humely-specific average, stays a step behind: it is defined in the method, not offered as the verdict.
 */
export function SharedSummary({ results, indicators, facts }: { results: SharedResults; indicators: Indicator[]; facts: PositiveFact[] }) {
  const t = useT();
  const analysis = results.analysis;
  const reading = readingOf(indicators);
  const view = analysis ? verdictView(analysis, indicators) : null;
  const hasPositives = facts.length > 0 || Boolean(analysis?.findings.some((f) => f.tone === 'positive'));
  const headline: Headline | null = view ? headlineOf(view, hasPositives) : null;
  const tone = headline ? TONE[HEADLINE_TONE[headline]] : TONE.neutral;
  const HeadIcon = headline ? HEADLINE_ICON[headline] : Info;
  const tooSmall = results.sent < results.samplePolicy.insufficientBelow;
  const indicative = !tooSmall && results.sent < results.samplePolicy.reliableFrom;

  const EYEBROW: Record<Headline, string> = { good: t('Vigilance encourageante'), mixed: t('Résultat nuancé'), watch: t('Vigilance à renforcer'), alert: t('Points d’alerte'), indicative: t('Résultats indicatifs') };
  const HEADING: Record<Headline, string> = {
    good: t('Les collaborateurs ont montré de bons réflexes face au faux message'),
    mixed: t('Des réflexes présents, des points de vigilance à renforcer'),
    watch: t('Plusieurs points de vigilance ressortent de cette campagne'),
    alert: t('Des comportements à risque ont été observés, en particulier des saisies d’identifiants'),
    indicative: t('Trop peu de messages envoyés pour tirer des conclusions'),
  };

  return (
    <section id="synthese" aria-labelledby="synthese-titre" className={`${CARD} scroll-mt-24 overflow-hidden print:break-inside-avoid`}>
      <div className="p-6 sm:p-8">
        {headline ? (
          <>
            <p className={`flex items-center gap-2 text-sm font-semibold ${tone.text}`}><HeadIcon size={17} aria-hidden />{EYEBROW[headline]}</p>
            <h2 id="synthese-titre" className="mt-2 max-w-3xl text-2xl font-bold leading-tight tracking-tight text-slate-950 sm:text-[30px] sm:leading-9">{HEADING[headline]}</h2>
          </>
        ) : (
          <h2 id="synthese-titre" className="text-2xl font-bold tracking-tight text-slate-950">{t('Résultats de la campagne')}</h2>
        )}
        <p className="mt-4 max-w-3xl text-base leading-7 text-slate-600">
          {tooSmall
            ? t('Seulement {count, plural, one {# message a été envoyé} other {# messages ont été envoyés}} : les chiffres ci-dessous sont indicatifs et aucune conclusion n’en est tirée.', { count: results.sent })
            : reading
              ? interpretation(t, reading, results.kpis.submittedUnique)
              : t('Les chiffres de cette campagne sont présentés ci-dessous.')}
          {indicative && <> {t('Résultats à lire avec prudence : {count} messages envoyés seulement.', { count: results.sent })}</>}
        </p>
      </div>

      <div className="grid divide-y divide-slate-100 border-t border-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
        {indicators.map((indicator) => <Figure key={indicator.key} indicator={indicator} quiet={tooSmall} />)}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4 text-sm sm:px-8">
        <p className="flex items-baseline gap-2 text-slate-600">
          <span>{t('Score de sensibilisation Humely')}</span>
          <span className="text-lg font-bold text-slate-950">{results.kpis.awarenessScore}</span><span className="text-slate-400">/ 100</span>
        </p>
        <a href="#methode" className="inline-flex h-9 items-center rounded font-medium text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 print:hidden">{t('Comment est-il calculé ?')}</a>
      </div>
    </section>
  );
}
