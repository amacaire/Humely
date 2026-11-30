"use client";

import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import { delayParts } from '../campaign-report/report-model';
import { TONE } from '../campaign-report/parts';
import { decimal, formatDateIn, withPercent } from '../../lib/format-locale';
import { useT, type TFunction } from '../../lib/i18n';
import type { Card, DeltaMissing, Reliability } from '../../lib/simulation-results';

/** A rate as the product writes it everywhere: « 8,4 % », « 100 % » (no needless decimal). */
export const pct = (rate: number) => { const value = Math.round(rate * 1000) / 10; return withPercent(decimal(value, Number.isInteger(value) ? 0 : 1)); };

/** « 3 déc. » without the closing dot: the date is inserted in sentences that supply their own punctuation (no « déc.. »). */
export const shortDate = (iso: string, timeZone?: string) => formatDateIn(new Date(iso), { day: 'numeric', month: 'short', timeZone: timeZone ?? 'UTC' }).replace(/\.$/, '');

export function delayText(t: TFunction, minutes: number): string {
  const parts = delayParts(minutes);
  if (!parts) return t('moins d’une minute');
  if (parts.unit === 'minute') return t('{count, plural, one {# minute} other {# minutes}}', { count: parts.value });
  if (parts.unit === 'hour') return t('{count, plural, one {# heure} other {# heures}}', { count: parts.value });
  return t('{count, plural, one {# jour} other {# jours}}', { count: parts.value });
}

export const sendsText = (t: TFunction, count: number) => t('{count, plural, one {# envoi} other {# envois}}', { count });

/** The sample's honesty, in words — « indicative » is a reading of the figure, never a hidden one. */
export function ReliabilityNote({ reliability, sends, compact = false }: { reliability: Reliability; sends: number; compact?: boolean }) {
  const t = useT();
  if (reliability === 'reliable') return null;
  return (
    <p className={`flex items-start gap-1.5 text-xs leading-5 ${reliability === 'insufficient' ? 'text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>
      <Info size={13} aria-hidden className="mt-0.5 shrink-0" />
      {compact && reliability === 'insufficient'
        ? t('Trop peu d’envois pour conclure : chiffre indicatif.')
        : reliability === 'insufficient'
        ? t('Seulement {sends} : trop peu pour en tirer une conclusion. Les chiffres sont donnés à titre indicatif.', { sends: sendsText(t, sends) })
        : t('{sends} : lecture indicative, un seul message de plus ou de moins peut déplacer le taux.', { sends: sendsText(t, sends) })}
    </p>
  );
}

const MISSING: Record<DeltaMissing, (t: TFunction) => string> = {
  'no-previous': (t) => t('aucune simulation envoyée sur la période précédente'),
  selection: (t) => t('comparaison indisponible pour une sélection de campagnes'),
  sample: (t) => t('la période précédente compte trop peu d’envois pour être comparée'),
  base: (t) => t('la base de calcul diffère de celle de la période précédente'),
};
export const missingText = (t: TFunction, reason: DeltaMissing) => MISSING[reason](t);

/**
 * The evolution against the previous period. Direction is always an arrow AND words; « better / worse » is said only when the gap is significant
 * (otherwise « écart non significatif »), and « better » depends on the indicator (fewer clicks, more reports).
 */
export function DeltaLine({ card, previousLabel, formatPrevious }: { card: Card; previousLabel: string; formatPrevious: (v: number) => string }) {
  const t = useT();
  const d = card.delta;
  if (!d) return null;
  const Icon = d.direction === 'up' ? ArrowUpRight : d.direction === 'down' ? ArrowDownRight : Minus;
  const tone = d.verdict === 'better' ? TONE.good.text : d.verdict === 'worse' ? TONE.watch.text : 'text-slate-600 dark:text-slate-400';
  const sign = d.points > 0 ? '+' : d.points < 0 ? '−' : '';
  const words = d.verdict === 'better' ? t('en amélioration') : d.verdict === 'worse' ? t('en dégradation') : d.direction === 'flat' ? t('stable') : t('écart non significatif');
  return (
    <p className={`flex flex-wrap items-center gap-x-1.5 text-sm font-semibold ${tone}`}>
      <Icon size={15} aria-hidden />
      <span>{sign}{t('{count, plural, one {# pt} other {# pts}}', { count: Math.abs(d.points) })}</span>
      <span className="font-medium">· {words}</span>
      {card.previous !== null && <span className="basis-full text-xs font-normal text-slate-500 dark:text-slate-400">{previousLabel} {formatPrevious(card.previous)}</span>}
    </p>
  );
}
