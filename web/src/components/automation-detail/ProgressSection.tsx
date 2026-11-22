"use client";

import { TrendLineChart } from '../analytics/TrendLineChart';
import { dateParts, levelLabel, pct, plural, READABLE_FROM, CHART_FROM, sentOn, type CampaignPoint, type Progress } from './automation-detail-model';
import { Section } from './parts';

const rowGrid = 'grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-6 gap-y-0.5 sm:grid-cols-[8rem_minmax(0,1fr)_6rem_6rem]';

/** Few campaigns: the figures of each, side by side — two points are a comparison, not a curve. */
function FewCampaigns({ campaigns, tz, note = true }: { campaigns: CampaignPoint[]; tz: string; note?: boolean }) {
  return (
    <div>
      <div className={`${rowGrid} border-b border-slate-100 pb-2 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400`}>
        <span className="hidden sm:block">Date</span><span>Campagne</span><span className="text-right">Clics</span><span className="text-right">Signalements</span>
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {campaigns.map((c) => (
          <li key={c.campaignId} className={`${rowGrid} py-3 text-sm`}>
            <span className="hidden text-slate-600 sm:block dark:text-slate-300">{sentOn(c) ? dateParts(sentOn(c), tz).short : '—'}</span>
            <span className="min-w-0 font-medium text-slate-900 dark:text-slate-100">{c.scenario?.name ?? c.name}{c.scenario?.difficulty && <span className="font-normal text-slate-500 dark:text-slate-400"> · {levelLabel(c.scenario.difficulty)}</span>}<span className="block text-xs font-normal text-slate-500 sm:hidden dark:text-slate-400">{sentOn(c) ? dateParts(sentOn(c), tz).short : ''}</span></span>
            <span className="text-right tabular-nums text-slate-900 dark:text-slate-100">{pct(c.kpis.clickRate)}</span>
            <span className="text-right tabular-nums text-slate-900 dark:text-slate-100">{pct(c.kpis.reportRate)}</span>
            {c.kpis.sent < READABLE_FROM && <span className="col-span-full text-xs text-amber-800 dark:text-amber-300">{plural(c.kpis.sent, 'destinataire', 'destinataires')} seulement : à lire avec prudence.</span>}
          </li>
        ))}
      </ul>
      {note && <p className="mt-4 text-sm leading-5 text-slate-500 dark:text-slate-400">La courbe d’évolution apparaît à partir de {CHART_FROM} campagnes terminées et mesurées ({plural(campaigns.length, 'campagne', 'campagnes')} pour l’instant) : avant, elle ne montrerait rien de fiable.</p>}
    </div>
  );
}

/**
 * How the results move from one campaign to the next. A curve only when there are enough measured campaigns for a curve to mean something (three); the scale is fixed from 0 to 100 %,
 * so a small number never looks big; each point is one campaign, and the campaigns that rest on few people are counted under the chart. Fewer campaigns: their figures in a short list.
 */
export function ProgressSection({ progress, inFlight, tz }: { progress: Progress; inFlight: boolean; tz: string }) {
  // A fixed scale starting at 0 (a small number never looks big), topped at the next quarter above the highest figure — not always 100 %, which would leave two thirds of the chart empty.
  const highest = progress.kind === 'chart' ? Math.max(...progress.campaigns.flatMap((c) => [c.kpis.clickRate, c.kpis.reportRate])) : 0;
  const scaleTop = Math.min(1, Math.max(0.5, Math.ceil(highest * 4) / 4 + (Math.ceil(highest * 4) / 4 === highest ? 0.25 : 0)));
  return (
    <Section id="progress" title="Progression" lead="Taux de clic et de signalement, campagne après campagne.">
      {progress.kind === 'empty' && (
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{inFlight ? 'Une campagne est en cours : elle apparaîtra ici une fois terminée.' : 'Pas encore de campagne terminée et mesurée : l’évolution se dessinera ici au fil des campagnes.'}</p>
      )}
      {progress.kind === 'few' && <FewCampaigns campaigns={progress.campaigns} tz={tz} />}
      {progress.kind === 'chart' && (
        <>
          {/* A phone is too narrow for a readable curve (its labels would shrink to nothing): the most recent campaigns are listed instead, with the same figures. */}
          <div className="sm:hidden">
            <FewCampaigns campaigns={progress.campaigns.slice(-6)} tz={tz} note={false} />
            {progress.campaigns.length > 6 && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Les 6 dernières campagnes sur {progress.campaigns.length}. La courbe complète s’affiche sur un écran plus large.</p>}
          </div>
          <div className="max-sm:hidden">
          <TrendLineChart
            timeAxis
            yMax={scaleTop}
            height={220}
            ariaLabel={`Évolution des taux de clic et de signalement sur ${progress.campaigns.length} campagnes`}
            series={[
              { label: 'Taux de clic', color: '#f59e0b', points: progress.campaigns.map((c) => ({ x: sentOn(c), y: c.kpis.clickRate, note: plural(c.kpis.sent, 'destinataire', 'destinataires') })) },
              { label: 'Taux de signalement', color: '#10b981', points: progress.campaigns.map((c) => ({ x: sentOn(c), y: c.kpis.reportRate, note: plural(c.kpis.sent, 'destinataire', 'destinataires') })) },
            ]}
          />
          </div>
          <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-sm leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p>Chaque point est une campagne terminée : {progress.campaigns.length} au total.</p>
            {progress.clickChange && progress.reportChange && (
              <p>Entre la première et la dernière : clics <span className="font-semibold text-slate-900 dark:text-slate-100">{pct(progress.clickChange.from)} → {pct(progress.clickChange.to)}</span>, signalements <span className="font-semibold text-slate-900 dark:text-slate-100">{pct(progress.reportChange.from)} → {pct(progress.reportChange.to)}</span>.</p>
            )}
            {progress.smallCount > 0 && <p className="text-amber-800 dark:text-amber-300">{plural(progress.smallCount, 'campagne a', 'campagnes ont')} moins de {READABLE_FROM} destinataires : ses points sont indicatifs{progress.clickChange ? '' : ', et aucune évolution globale n’est annoncée'}.</p>}
          </div>
        </>
      )}
    </Section>
  );
}
