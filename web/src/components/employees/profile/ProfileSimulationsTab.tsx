"use client";

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { ArrowDownUp, ArrowRight, Flag, Mail, MailOpen, MousePointerClick, Search, X } from 'lucide-react';
import { filterRows, groupByMonth, OUTCOME_LABELS, outcomeOf, RECEIVED_OUTCOMES, summarize, takeRows, trend, type Outcome, type ReceivedOutcome, type SimulationRow } from '../../../lib/employee-simulations';
import { useLocale, useT } from '../../../lib/i18n';

const PAGE = 30;
const SEARCH_FROM = 10;

/** Colour carries the outcome, the icon and the words say it too. */
const LOOK: Record<ReceivedOutcome, { icon: typeof Mail; text: string; fill: string }> = {
  clicked: { icon: MousePointerClick, text: 'text-amber-800 dark:text-amber-300', fill: 'bg-amber-500' },
  reported: { icon: Flag, text: 'text-emerald-700 dark:text-emerald-300', fill: 'bg-emerald-500' },
  opened: { icon: MailOpen, text: 'text-sky-700 dark:text-sky-300', fill: 'bg-sky-500' },
  none: { icon: Mail, text: 'text-slate-600 dark:text-slate-300', fill: 'bg-slate-300 dark:bg-slate-600' },
};
const monthName = (date: Date, locale: string) => { const s = date.toLocaleDateString(locale, { month: 'long', year: 'numeric' }); return s.charAt(0).toLocaleUpperCase(locale) + s.slice(1); };

/**
 * The simulations this person received, as the tracking recorded them: one line per simulation, the furthest step seen (sent, opened, clicked, reported).
 * Only counts are shown — no rate, no delay — because the record holds nothing that would justify one. The legend doubles as the outcome filter; the list is
 * grouped by month. Shown only to a member who may read campaign results (employees.view alone gives no outcomes).
 */
export function ProfileSimulationsTab({ campaigns, canSeeRisk, employeeId }: { campaigns: SimulationRow[]; canSeeRisk: boolean; employeeId: string }) {
  const t = useT();
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [order, setOrder] = useState<'recent' | 'oldest'>('recent');
  const [limit, setLimit] = useState(PAGE);

  const summary = useMemo(() => summarize(campaigns), [campaigns]);
  const months = useMemo(() => trend(campaigns), [campaigns]);
  const shownRows = useMemo(() => filterRows(campaigns, { query, outcome }), [campaigns, query, outcome]);
  const groups = useMemo(() => groupByMonth(shownRows, order), [shownRows, order]);
  const filtered = query.trim() !== '' || outcome !== null;
  const clearFilters = () => { setQuery(''); setOutcome(null); setLimit(PAGE); };

  if (campaigns.length === 0) {
    return (
      <section aria-label={t('Simulations reçues')} className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Aucune simulation reçue')}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{t('Cette personne n’a reçu aucune simulation pour le moment.')}</p>
      </section>
    );
  }

  // The rows are cut at `limit` across the month groups, so « Afficher la suite » always continues where the list stopped.
  const visible = takeRows(groups, limit);
  const hiddenCount = shownRows.length - visible.reduce((n, g) => n + g.shown.length, 0);

  return (
    <div className="space-y-6">
      <section aria-labelledby="sim-summary" className="rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-x-10 gap-y-6 px-5 py-5 md:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 id="sim-summary" className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# simulation reçue} other {# simulations reçues}}', { count: summary.received })}</h3>
              {canSeeRisk && <Link href={`/risk/employees/${employeeId}`} className="group inline-flex min-h-8 items-center gap-1 rounded text-sm font-medium text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">{t('Voir le profil de risque humain')}<ArrowRight size={14} aria-hidden className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" /></Link>}
            </div>
            {summary.received > 0 && (
              <>
                <div aria-hidden className="mt-3 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
                  {RECEIVED_OUTCOMES.filter((o) => summary.counts[o] > 0).map((o) => <span key={o} className={`${LOOK[o].fill} first:rounded-l-full last:rounded-r-full`} style={{ flexGrow: summary.counts[o], flexBasis: 0 }} />)}
                </div>
                <div role="group" aria-label={t('Filtrer par résultat')} className="mt-3 grid max-w-md grid-cols-2 gap-1">
                  {RECEIVED_OUTCOMES.map((o) => {
                    const count = summary.counts[o];
                    const Icon = LOOK[o].icon;
                    const on = outcome === o;
                    return (
                      <Fragment key={o}>
                        <button type="button" aria-pressed={on} disabled={count === 0 && !on} onClick={() => { setOutcome(on ? null : o); setLimit(PAGE); }} className={`inline-flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 ${on ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                          <Icon size={15} aria-hidden className={on ? '' : LOOK[o].text} />
                          <span className={on ? '' : 'text-slate-700 dark:text-slate-200'}>{t(OUTCOME_LABELS[o])}</span>
                          <span className={`font-semibold tabular-nums ${on ? '' : 'text-slate-950 dark:text-slate-100'}`}>{count}</span>
                        </button>
                      </Fragment>
                    );
                  })}
                </div>
                <p className="mt-3 max-w-xl text-xs leading-5 text-slate-500 dark:text-slate-400">{t('« Sans interaction » : ni ouverture ni clic enregistrés. Cela ne prouve pas que le message n’a pas été lu : une ouverture n’est détectée que si les images sont chargées.')}</p>
              </>
            )}
            {summary.notReceived > 0 && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('{count, plural, one {# autre simulation n’est pas comptée : en attente d’envoi ou échec d’envoi.} other {# autres simulations ne sont pas comptées : en attente d’envoi ou échec d’envoi.}}', { count: summary.notReceived })}</p>}
          </div>
          {months.length >= 2 && <MonthlyTrend months={months} locale={locale} />}
        </div>
      </section>

      <section aria-labelledby="sim-list-title">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 id="sim-list-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('Historique')} <span className="ml-1 font-normal tabular-nums text-slate-600 dark:text-slate-400">{filtered ? t('{shown} sur {total}', { shown: shownRows.length, total: campaigns.length }) : campaigns.length}</span>
            {filtered && <button type="button" onClick={clearFilters} className="ml-3 inline-flex min-h-8 items-center gap-1 rounded px-1 text-xs font-medium text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300"><X size={12} aria-hidden />{t('Effacer les filtres')}</button>}
          </h3>
          <div className="flex items-center gap-2">
            {campaigns.length >= SEARCH_FROM && (
              <div className="relative">
                <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <label htmlFor="sim-search" className="sr-only">{t('Chercher une simulation')}</label>
                <input id="sim-search" type="text" inputMode="search" autoComplete="off" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} placeholder={t('Nom de la simulation')} className="h-9 w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:w-56" />
              </div>
            )}
            {campaigns.length > 1 && <button type="button" onClick={() => setOrder((o) => (o === 'recent' ? 'oldest' : 'recent'))} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><ArrowDownUp size={14} aria-hidden />{order === 'recent' ? t('Plus récentes') : t('Plus anciennes')}</button>}
          </div>
        </div>

        {shownRows.length === 0 ? (
          <p role="status" className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">{t('Aucune simulation ne correspond à ces filtres.')}</p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
            {visible.map((g) => (
              <section key={g.key} aria-labelledby={`sim-month-${g.key}`}>
                <h4 id={`sim-month-${g.key}`} className="flex flex-wrap items-baseline gap-x-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200 [&:not(:first-child)]:border-t md:px-6">
                  {g.date ? monthName(g.date, locale) : t('Sans date d’envoi')}
                  <span className="font-normal text-slate-500 dark:text-slate-400">{g.date ? `· ${t('{count, plural, one {# simulation} other {# simulations}}', { count: g.rows.length })}${g.clicked > 0 ? ` · ${t('{count, plural, one {# clic} other {# clics}}', { count: g.clicked })}` : ''}` : `· ${g.rows.length}`}</span>
                </h4>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {g.shown.map((row) => <SimulationLine key={row.campaignId} row={row} locale={locale} />)}
                </ul>
              </section>
            ))}
          </div>
        )}
        {hiddenCount > 0 && <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mt-3 min-h-9 rounded-lg px-2 text-sm font-medium text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">{t('Afficher les {count} suivantes', { count: Math.min(PAGE, hiddenCount) })}</button>}
      </section>
    </div>
  );
}

function SimulationLine({ row, locale }: { row: SimulationRow; locale: string }) {
  const t = useT();
  const outcome = outcomeOf(row.status);
  const received = (RECEIVED_OUTCOMES as readonly Outcome[]).includes(outcome);
  const look = received ? LOOK[outcome as ReceivedOutcome] : null;
  const Icon = look?.icon ?? Mail;
  const day = row.sentAt ? new Date(row.sentAt).toLocaleDateString(locale, { day: 'numeric', month: 'short' }) : t('pas envoyée');
  return (
    <li>
      <Link href={`/campaigns/${row.campaignId}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-2.5 outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:hover:bg-slate-800/50 sm:grid-cols-[minmax(0,1fr)_5rem_10rem] md:px-6">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">{row.campaignName}</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400 sm:hidden">{day}</span>
        </span>
        <span className="hidden text-sm tabular-nums text-slate-600 dark:text-slate-300 sm:block">{day}</span>
        <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${look?.text ?? 'text-slate-500 dark:text-slate-400'}`}><Icon size={14} aria-hidden />{t(OUTCOME_LABELS[outcome])}</span>
      </Link>
    </li>
  );
}

/** Simulations received per month, by outcome: counts only. The list below, grouped by month, is its text alternative. */
function MonthlyTrend({ months, locale }: { months: ReturnType<typeof trend>; locale: string }) {
  const t = useT();
  const max = Math.max(...months.map((m) => m.total));
  const label = (m: (typeof months)[number]) => `${monthName(m.date, locale)} : ${t('{count, plural, one {# simulation} other {# simulations}}', { count: m.total })}, ${t('{count, plural, one {# clic} other {# clics}}', { count: m.counts.clicked })}`;
  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('Par mois')}</h4>
      <div role="img" aria-label={`${t('Simulations reçues par mois')} — ${months.map(label).join(' ; ')}`} className="flex h-28 items-end gap-2">
        {months.map((m) => (
          <div key={m.key} title={label(m)} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1">
            <span aria-hidden className="text-center text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-300">{m.total}</span>
            <span aria-hidden className="flex w-full flex-col-reverse overflow-hidden rounded-md" style={{ height: `${Math.max(6, (m.total / max) * 72)}px` }}>
              {RECEIVED_OUTCOMES.slice().reverse().map((o) => m.counts[o] > 0 && <span key={o} className={LOOK[o].fill} style={{ flexGrow: m.counts[o], flexBasis: 0 }} />)}
            </span>
            <span aria-hidden className="truncate text-center text-[11px] text-slate-500 dark:text-slate-400">{m.date.toLocaleDateString(locale, { month: 'short' })}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
