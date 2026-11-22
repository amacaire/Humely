"use client";

import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, Equal, Info } from 'lucide-react';
import { compareWithPrevious, dateParts, figureOf, levelLabel, pct, plural, READABLE_FROM, sentOn, toneOfChange, type CampaignPoint, type FigureKind } from './automation-detail-model';
import { Section } from './parts';

const BAR = { click: 'bg-amber-500', report: 'bg-emerald-500' } as const;

/** The line that tells how a figure moved against the campaign before it — only a real change or an equality; the cases with nothing to compare are said once, for both indicators, by the parent. */
function ChangeLine({ kind, latest, previous, tz }: { kind: FigureKind; latest: CampaignPoint | undefined; previous: CampaignPoint | undefined; tz: string }) {
  const change = compareWithPrevious(latest, previous, kind);
  if (!change || !previous || change.kind === 'first' || change.kind === 'too-small') return null;
  const when = dateParts(sentOn(previous), tz).short;
  const tone = change.kind === 'same' ? 'neutral' : toneOfChange(kind, change.kind);
  const Icon = change.kind === 'up' ? ArrowUp : change.kind === 'down' ? ArrowDown : Equal;
  return (
    <p className="mt-3 flex items-start gap-1.5 text-sm leading-5 text-slate-600 dark:text-slate-400">
      <Icon size={14} aria-hidden className={`mt-0.5 shrink-0 ${tone === 'good' ? 'text-emerald-600 dark:text-emerald-400' : tone === 'watch' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
      <span>
        {change.kind === 'same' ? 'Identique' : <span className={`font-semibold ${tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>{plural(change.points, 'point', 'points')} de {change.kind === 'up' ? 'plus' : 'moins'}</span>}
        {' '}que la campagne du {when} ({pct(change.previousRate)}).
      </span>
    </p>
  );
}

/**
 * One indicator of the last finished campaign — and only what the data supports. A real 0 % is a figure; "not measured" is words, never 0 %.
 */
function Metric({ kind, label, help, latest, previous, tz }: { kind: FigureKind; label: string; help: string; latest: CampaignPoint | undefined; previous: CampaignPoint | undefined; tz: string }) {
  const figure = figureOf(latest, kind);
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{label}</h3>
      <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{help}</p>
      {figure.state === 'value' ? (
        <>
          <p className="mt-4 text-[2.75rem] font-semibold leading-none tracking-tight text-slate-950 tabular-nums dark:text-slate-100">{pct(figure.rate)}</p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{plural(figure.people, 'personne', 'personnes')} sur {figure.sent}</p>
          <div role="img" aria-label={`${pct(figure.rate)} sur une échelle de 0 à 100 %`} className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className={`h-full rounded-full ${BAR[kind]}`} style={{ width: `${Math.max(figure.rate > 0 ? 2 : 0, Math.min(100, figure.rate * 100))}%` }} />
          </div>
          <ChangeLine kind={kind} latest={latest} previous={previous} tz={tz} />
        </>
      ) : (
        <>
          <p className="mt-4 text-[2.75rem] font-semibold leading-none tracking-tight text-slate-300 dark:text-slate-600" aria-hidden>—</p>
          <p className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-300">
            {figure.state === 'unmeasured' ? 'Non mesuré : aucun e-mail n’a été remis pour cette campagne.' : 'Pas encore mesuré : aucune campagne terminée.'}
          </p>
        </>
      )}
    </div>
  );
}

/**
 * The results of the last finished campaign, the two indicators side by side so they read together, and — under them, in one sentence rather than a third card — how much the
 * automation has done (the last and next runs are in the header and in "Prochaine campagne"). Empty and in-progress cases say what is going on instead of showing zeros.
 */
export function PerformanceOverview({
  latest, previous, finishedCount, inFlight, frequencyLabel, status, tz,
}: {
  latest: CampaignPoint | undefined;
  previous: CampaignPoint | undefined;
  finishedCount: number;
  /** A campaign of this automation is being sent or observed right now. */
  inFlight: boolean;
  frequencyLabel: string;
  status: string;
  tz: string;
}) {
  const sentDay = latest ? dateParts(sentOn(latest), tz).short : null;
  const smallest = latest && latest.kpis.sent > 0 && latest.kpis.sent < READABLE_FROM ? latest.kpis.sent : null;
  // Nothing to compare with: said once for both indicators (a first measure, or a campaign too small on one side), never repeated under each.
  const nothingToCompare = latest ? compareWithPrevious(latest, previous, 'click') : null;
  const cannotCompare = nothingToCompare && (nothingToCompare.kind === 'first' || nothingToCompare.kind === 'too-small') ? nothingToCompare.kind : null;
  const link = latest ? <Link href={`/campaigns/${latest.campaignId}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg text-sm font-semibold text-violet-700 outline-none hover:text-violet-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Voir la campagne<ArrowRight size={15} aria-hidden /></Link> : undefined;

  return (
    <Section
      id="results"
      title="Résultats"
      lead={latest ? <>Dernière campagne terminée{latest.scenario?.name ? ` : ${latest.scenario.name}` : ''}{latest.scenario?.difficulty ? ` (${levelLabel(latest.scenario.difficulty).toLowerCase()})` : ''}{sentDay ? `, envoyée le ${sentDay}` : ''}.</> : 'Aucune campagne terminée pour l’instant.'}
      action={link}
    >
      {inFlight && (
        <p className="mb-6 rounded-xl bg-violet-50 px-4 py-3 text-sm leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">Une campagne est en cours : ses résultats seront comptés ici dès qu’elle sera terminée.</p>
      )}
      {latest ? (
        <>
          <div className="grid gap-8 sm:grid-cols-2 sm:gap-10">
            <Metric kind="click" label="Taux de clic" help="Personnes qui ont cliqué sur le lien du faux e-mail." latest={latest} previous={previous} tz={tz} />
            <Metric kind="report" label="Taux de signalement" help="Personnes qui ont signalé le faux e-mail comme suspect." latest={latest} previous={previous} tz={tz} />
          </div>
          {(smallest !== null || cannotCompare) && (
            <div className="mt-6 space-y-1.5 text-sm leading-5">
              {smallest !== null && <p className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300"><Info size={14} aria-hidden className="mt-0.5 shrink-0" /><span>Échantillon faible : {plural(smallest, 'destinataire', 'destinataires')} seulement. À lire avec prudence, ces taux ne permettent pas de conclure.</span></p>}
              {cannotCompare === 'first' && <p className="text-slate-600 dark:text-slate-400">Première mesure : pas encore de comparaison avec une campagne précédente.</p>}
              {cannotCompare === 'too-small' && <p className="text-slate-600 dark:text-slate-400">Pas de comparaison avec la campagne précédente : il faut au moins {READABLE_FROM} destinataires sur chacune des deux.</p>}
            </div>
          )}
          <p className="mt-7 border-t border-slate-100 pt-5 text-sm leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{plural(finishedCount, 'campagne terminée', 'campagnes terminées')}</span> depuis le début, {frequencyLabel}.
          </p>
        </>
      ) : (
        // Nothing finished yet: one honest sentence, not two empty columns of dashes.
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">
          {inFlight || status === 'ACTIVE' ? 'Le taux de clic et le taux de signalement s’afficheront ici dès la fin de la première campagne.' : 'Le taux de clic et le taux de signalement s’afficheront ici après la première campagne terminée de cette automatisation.'}
        </p>
      )}
    </Section>
  );
}
