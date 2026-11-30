"use client";

import Link from 'next/link';
import { ChevronDown, Hourglass } from 'lucide-react';
import { useId, useState } from 'react';
import { CARD } from '../campaign-report/parts';
import { shortDate } from './parts';
import { useT, type TFunction } from '../../lib/i18n';
import { useCanOpen } from '../../lib/use-can-open';
import type { MeasuredCampaign, MeasurementReading } from '../../lib/simulation-results';

function stateText(t: TFunction, c: MeasuredCampaign, tz?: string): string {
  if (c.stage === 'observing' && c.measuredAt) return t('résultats définitifs le {date}', { date: shortDate(c.measuredAt, tz) });
  return c.status === 'PAUSED' ? t('campagne en pause') : t('envoi en cours');
}

/**
 * Which figures can still move. Two cases, never mixed:
 * - no campaign/status filter: the figures cover the campaigns whose results are FINAL; the others are named here, outside every figure, until their
 *   observation window after the last sending is over (before that almost nobody has reacted, so the score would look too good);
 * - a campaign/status filter: the figures cover the campaigns as they stand, so those still being measured are PROVISIONAL, named and tagged.
 * `onShowCampaign` narrows the page to one campaign — the way to read its provisional results here; the campaign's own report is a link.
 */
export function MeasurementNotice({ reading, timeZone, onShowCampaign, onResetScope }: { reading: MeasurementReading; timeZone?: string; onShowCampaign: (id: string) => void; onResetScope: () => void }) {
  const t = useT();
  const canOpen = useCanOpen();
  const [open, setOpen] = useState(false);
  const listId = useId();
  const list = reading.mode === 'final' ? reading.pending : reading.provisional;
  if (list.length === 0) return null;
  const provisional = reading.mode === 'all';
  const first = list.map((c) => c.measuredAt).filter((d): d is string => Boolean(d)).sort()[0];

  return (
    <aside aria-label={provisional ? t('Résultats provisoires') : t('Campagnes en cours de mesure')} className={`${CARD} px-5 py-4`}>
      <div className="flex items-start gap-3">
        <Hourglass size={17} aria-hidden className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />
        <div className="min-w-0 flex-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {provisional
              ? t('{count, plural, one {# campagne de ce filtre a des résultats provisoires} other {# campagnes de ce filtre ont des résultats provisoires}}', { count: list.length })
              : t('{count, plural, one {# campagne est en cours de mesure : elle n’est pas comptée ci-dessous} other {# campagnes sont en cours de mesure : elles ne sont pas comptées ci-dessous}}', { count: list.length })}
          </p>
          <p className="mt-0.5">
            {provisional
              ? t('Ce filtre compte les campagnes telles qu’elles sont aujourd’hui, avant la fin de leur période d’observation : leurs chiffres peuvent encore bouger{date}.', { date: first ? t(' jusqu’au {date}', { date: shortDate(first, timeZone) }) : '' })
              : t('Un résultat n’est définitif que {days, plural, one {# jour} other {# jours}} après le dernier envoi : avant, presque personne n’a encore réagi et le score paraîtrait trop bon.{first}', { days: reading.observationDays, first: first ? ` ${t('Premiers résultats définitifs le {date}.', { date: shortDate(first, timeZone) })}` : '' })}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1">
            <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)} className="inline-flex min-h-9 items-center gap-1 rounded font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">
              {open ? t('Masquer la liste') : t('Voir les campagnes')}<ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
            </button>
            {provisional && <button type="button" onClick={onResetScope} className="inline-flex min-h-9 items-center rounded font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{t('Revenir aux résultats définitifs')}</button>}
          </div>
          {open && (
            <ul id={listId} className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
              {list.map((c) => {
                const href = `/campaigns/${c.campaignId}/report`;
                return (
                  <li key={c.campaignId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5">
                    <span className="min-w-0"><span className="break-words font-medium text-slate-900 dark:text-slate-100">{c.name}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{stateText(t, c, timeZone)}</span></span>
                    <span className="flex flex-wrap gap-x-4">
                      {!provisional && <button type="button" onClick={() => onShowCampaign(c.campaignId)} className="inline-flex min-h-9 items-center rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{t('Voir ses résultats provisoires ici')}</button>}
                      {canOpen(href) && <Link href={href} className="inline-flex min-h-9 items-center rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{t('Ouvrir son rapport')}</Link>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </aside>
  );
}
