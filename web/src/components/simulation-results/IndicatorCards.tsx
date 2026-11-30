"use client";

import { AlertTriangle, CheckCircle2, Info, KeyRound, MousePointerClick, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react';
import { CARD, TONE, useGrown } from '../campaign-report/parts';
import { DeltaLine, missingText, pct, ReliabilityNote } from './parts';
import { useT } from '../../lib/i18n';
import { opensOf, type Card, type CardKey, type DeltaMissing } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';

const ICON: Record<Exclude<CardKey, 'score'>, LucideIcon> = { click: MousePointerClick, submission: KeyRound, report: ShieldCheck };
const ICON_BG: Record<'good' | 'watch' | 'alert' | 'neutral', string> = {
  good: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  watch: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  alert: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
};

/**
 * The three behaviours that matter, each read the way it deserves: a click is a risk, typed credentials are the most worrying, a report is the good reflex
 * (a high report rate is never a problem). Each card says what it measures, shows the volume next to the rate, where it stands against the vigilance cutoff
 * and how it moved — and says so when the sample is too small to judge. The detected opens come last, in grey: they are an estimate.
 */
export function IndicatorCards({ cards, overview }: { cards: Card[]; overview: ReportOverview }) {
  const t = useT();
  const behaviours = cards.filter((c): c is Card & { key: Exclude<CardKey, 'score'> } => c.key !== 'score');
  // When every card lacks an evolution for the same reason, the reason is said once under the cards rather than three times inside them.
  const reasons = new Set(behaviours.filter((c) => c.value !== null).map((c) => c.deltaMissing));
  const sharedReason: DeltaMissing | null = reasons.size === 1 && !behaviours.some((c) => c.delta) ? ([...reasons][0] ?? null) : null;
  const opens = opensOf(overview);

  return (
    <section aria-labelledby="indicateurs-title" className="scroll-mt-24">
      <h2 id="indicateurs-title" className="sr-only">{t('Les trois comportements mesurés')}</h2>
      <ul className="grid gap-4 md:grid-cols-3">
        {behaviours.map((card) => <li key={card.key} className="flex"><IndicatorCard card={card} hideMissing={sharedReason !== null} /></li>)}
      </ul>
      <div className="mt-3 space-y-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
        {sharedReason && <p>{t('Pas de comparaison avec la période précédente : {reason}.', { reason: missingText(t, sharedReason) })}</p>}
        <p className="flex items-start gap-1.5"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />{t('Ouvertures détectées : {rate} — indicatif seulement : beaucoup de messageries bloquent la détection ou ouvrent les messages à la place du destinataire, l’ouverture n’entre dans aucune conclusion.', { rate: pct(opens.rate) })}</p>
      </div>
    </section>
  );
}

function IndicatorCard({ card, hideMissing }: { card: Card & { key: Exclude<CardKey, 'score'> }; hideMissing: boolean }) {
  const t = useT();
  const grown = useGrown();
  const Icon = ICON[card.key];
  const tone = TONE[card.tone];
  const TITLE = { click: t('Taux de clic'), submission: t('Saisie d’identifiants'), report: t('Taux de signalement') };
  const MEANING = {
    click: t('Part des envois suivis d’un clic sur le lien. Un clic est un risque : plus il est bas, mieux c’est.'),
    submission: t('Part des envois où des identifiants ont été saisis sur la page de simulation. C’est le signal le plus préoccupant : en vrai, ces mots de passe seraient compromis.'),
    report: t('Part des envois que le destinataire a signalés. Signaler est le bon réflexe : plus il est haut, mieux c’est.'),
  };
  const unmeasured = card.state === 'unmeasured';

  // The state, always in words with an icon: colour never carries it alone.
  let StateIcon: LucideIcon = Info;
  let state = t('À lire avec prudence');
  if (unmeasured) state = t('Non mesurée');
  else if (card.state === 'beyond') { StateIcon = card.tone === 'alert' ? ShieldAlert : AlertTriangle; state = card.direction === 'min' ? t('Sous le repère') : t('Au-dessus du repère'); }
  else if (card.state === 'within' || card.state === 'none') { StateIcon = CheckCircle2; state = card.key === 'submission' && card.state === 'within' ? t('Sous le repère, à suivre') : card.direction === 'min' ? t('Au-dessus du repère') : t('Sous le repère'); }

  const volume = unmeasured ? t('Aucune campagne de la période n’avait de page de simulation où saisir des identifiants.')
    : card.key === 'report' ? t('{count} sur {base} envois signalés', { count: card.count ?? 0, base: card.base ?? 0 })
      : card.key === 'click' ? t('{count} sur {base} envois suivis d’un clic', { count: card.count ?? 0, base: card.base ?? 0 })
        : t('{count} sur {base} envois comportant une page de simulation', { count: card.count ?? 0, base: card.base ?? 0 });

  const aria = unmeasured ? t('{title} : non mesurée', { title: TITLE[card.key] })
    : t('{title} : {value}, {state}. {volume}.', { title: TITLE[card.key], value: pct(card.value ?? 0), state, volume });

  return (
    <article aria-label={aria} className={`${CARD} flex w-full flex-col p-5`}>
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ICON_BG[card.tone]}`}><Icon size={17} aria-hidden /></span>
        <span className={`flex items-center gap-1.5 text-xs font-semibold ${tone.text}`}><StateIcon size={14} aria-hidden />{state}</span>
      </div>
      <h3 className="mt-4 text-sm font-semibold text-slate-700 dark:text-slate-200">{TITLE[card.key]}</h3>
      <p className="mt-1 text-4xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-50">{unmeasured ? '—' : pct(card.value ?? 0)}</p>
      <p className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-300">{volume}</p>

      {!unmeasured && (
        <div className="mt-4">
          <div className="relative h-2 rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={card.threshold !== null ? t('{value} sur une échelle de 0 à 100 %, repère de vigilance à {threshold}', { value: pct(card.value ?? 0), threshold: pct(card.threshold) }) : t('{value} sur une échelle de 0 à 100 %', { value: pct(card.value ?? 0) })}>
            <div className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${grown ? Math.min(100, (card.value ?? 0) * 100) : 0}%`, minWidth: grown && (card.count ?? 0) > 0 ? 4 : 0, background: tone.bar }} />
            {card.threshold !== null && <span aria-hidden className="absolute -top-1 h-4 w-0.5 rounded bg-slate-700 dark:bg-slate-200" style={{ left: `${Math.min(100, card.threshold * 100)}%` }} />}
          </div>
          {card.threshold !== null && <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{card.direction === 'min' ? t('Repère de vigilance : au moins {threshold}', { threshold: pct(card.threshold) }) : t('Repère de vigilance : au plus {threshold}', { threshold: pct(card.threshold) })}</p>}
        </div>
      )}

      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        {card.delta ? <DeltaLine card={card} previousLabel={t('Période précédente :')} formatPrevious={pct} />
          : !hideMissing && card.deltaMissing && !unmeasured && <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Pas de comparaison : {reason}.', { reason: missingText(t, card.deltaMissing) })}</p>}
        {!unmeasured && <ReliabilityNote reliability={card.reliability} sends={card.base ?? 0} compact />}
        {card.interval && card.reliability !== 'insufficient' && <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Fourchette plausible à 95 % : de {low} à {high}.', { low: pct(card.interval.low), high: pct(card.interval.high) })}</p>}
      </div>
      <p className="mt-auto pt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{MEANING[card.key]}</p>
    </article>
  );
}
