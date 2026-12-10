"use client";

import Link from 'next/link';
import { Download, Plus, RotateCcw, Target } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, HttpError } from '../../../lib/api';
import { homePath } from '../../../lib/home-path';
import { downloadReportPdf } from '../../../lib/report-pdf';
import { isQuickStartDismissed, rememberQuickStartDismissed } from '../../../lib/quickstart-dismissal';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { tr, useT } from '../../../lib/i18n';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { AttentionList } from '../../../components/dashboard/AttentionList';
import { GettingStartedCard } from '../../../components/dashboard/GettingStartedCard';
import { TeamsToWatch } from '../../../components/dashboard/TeamsToWatch';
import { VigilanceHero } from '../../../components/dashboard/VigilanceHero';
import { ReactionWaffle } from '../../../components/dashboard/ReactionWaffle';
import { ScoreTimeline, type ScorePoint } from '../../../components/dashboard/ScoreTimeline';
import { RecentCampaigns, type RecentCampaign } from '../../../components/dashboard/RecentCampaigns';
import { RestrictedDetails } from '../../../components/dashboard/RestrictedDetails';
import { PilotageTiles, type Coverage, type HumanRisk, type TrainingFigures } from '../../../components/dashboard/PilotageTiles';
import { PERIODS, behaviorFacts, buildAttention, buildRecommendations, buildVerdict, measuringReason, pendingSummary, summarizeReactions, trendPhrase, type AttentionFacts, type BehaviorBreakdown, type PendingCampaign, type PeriodId } from '../../../components/dashboard/dashboard-utils';
import type { HeroNotice } from '../../../components/dashboard/VigilanceHero';
import { CAME_BACK_TO_QUICK_START, QuickStartDialog } from '../../../components/QuickStartDialog';
import { ActivationCard } from '../../../components/commercial/ActivationCard';
import { markQuickStartHandled } from '../../../lib/quickstart-gate';
import { HelpLink } from '../../../components/help/HelpLink';

/** Every campaign figure is the Reports page's own for the same period (api/src/dashboard/dashboard.service.ts):
 * evolutions are null when there is nothing to compare with (`comparison`). */
type Dashboard = {
  comparison?: { available: boolean; reason: string | null };
  kpis: {
    /** Sends of the campaigns with final results (the period's other campaigns are in `measurement.pending`). */
    targeted: { value: number };
    campaignCount: { value: number; previous: number | null };
    awarenessScore: { value: number; delta: number | null };
    clickRate: { value: number; delta: number | null };
    submissionRate: { value: number; delta: number | null };
    reportRate: { value: number; delta: number | null };
  };
  scoreTrend: ScorePoint[];
  recommendations: string[];
  recentCampaigns: RecentCampaign[];
  onboarding: { completed: boolean };
  behaviorBreakdown: BehaviorBreakdown | null;
  /** The reader's groups when their access is limited to some: every figure covers those people only. */
  restrictedToGroups?: string[] | null;
  measurement: { observationDays: number; pending: PendingCampaign[] };
  coverage: Coverage;
  training: TrainingFigures;
  /** Null without risk.view, with the RISK module locked, or before the first calculation. */
  humanRisk: HumanRisk | null;
  /** `smallPopulation`: fewer people than the threshold — the API sent no behavioural figure to this reader. */
  privacy: { minGroupSize: number; people: number; smallPopulation: boolean };
  /** `detailed` false: reactions, curves and recent campaigns were withheld for this reader (not empty). */
  access?: { detailed: boolean };
  /** "À faire maintenant", counted by the API for this reader (never cached). */
  attention?: AttentionFacts;
};

export default function DashboardPage() {
  const t = useT();
  const { user, hasPermission } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  // The dashboard needs "Voir le dashboard": a member without it (a custom "Support RH" role…) is sent to the first page they
  // can open instead of a 403 with a retry that could never succeed (P2). The menu entry is hidden for them too.
  const canView = hasPermission('analytics.view');
  useEffect(() => {
    if (user && !canView) router.replace(homePath(user.permissions));
  }, [user, canView, router]);
  // The quick start sets the organisation up (people, sending server, policies) and its completion needs
  // organization.settings.manage: it opens by itself only for those who can act on it (P1), and "not now" is remembered.
  const canSetUp = hasPermission('organization.settings.manage');
  // The quick start comes first (it sets the organisation up); the guided tour opens once it has been dealt with (lib/quickstart-gate.ts).
  const [dismissedWelcome, setDismissedWelcome] = useState(() => isQuickStartDismissed(user?.tenantId, user?.id));
  const dismissWelcome = () => { rememberQuickStartDismissed(user?.tenantId, user?.id); setDismissedWelcome(true); markQuickStartHandled(); };
  // Returning from the quick start's Microsoft consent: the layout reopens the quick start, so this one stays closed.
  const [returnedToQuickStart] = useState(() => CAME_BACK_TO_QUICK_START || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('quickstart') === '1'));
  const [period, setPeriod] = useState<PeriodId>('30d');
  const periodMeta = PERIODS.find((p) => p.id === period)!;
  const { data, isLoading, isError, error, isPlaceholderData, refetch } = useQuery<Dashboard>({ queryKey: ['dashboard', period], queryFn: () => apiFetch<Dashboard>(`/dashboard?period=${period}`), placeholderData: (previous) => previous, enabled: canView });

  // "À faire" comes counted from the API with the dashboard (campaign states, real reports to qualify, whether anything was
  // started): the page no longer downloads every campaign, course and report to derive it (T1).
  const canCampaigns = hasPermission('campaigns.view');
  const canCreate = hasPermission('campaigns.create');
  const attention = buildAttention(data?.attention);
  const nothingStarted = Boolean(data?.attention?.campaigns?.nothingStarted);

  // The Reports PDF of the same period, without a filter: the campaigns with final results — the very figures of this page.
  const canExport = hasPermission('reports.export');
  const exportPdf = useMutation({
    mutationFn: () => downloadReportPdf(`period=${period}`),
    onSuccess: () => toast.success(tr('Rapport PDF téléchargé.')),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Génération du PDF impossible')),
  });

  const completeOnboarding = useMutation({
    mutationFn: () => apiFetch('/onboarding/complete', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Impossible d’enregistrer la configuration.')),
    onSettled: () => { setDismissedWelcome(true); markQuickStartHandled(); },
  });

  if (!canView) return null; // on the way to the member's own home page (effect above)

  if (isLoading && !data) return <div role="status" aria-label={t('Chargement du tableau de bord')} className="space-y-4"><div className="h-14 w-72 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-44 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="grid gap-4 lg:grid-cols-2"><div className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div></div>;
  if (isError && error instanceof HttpError && error.status === 403) return <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"><p className="font-semibold text-slate-900 dark:text-slate-100">{t('Le tableau de bord n’est pas inclus dans votre accès.')}</p><p className="mt-1">{t('Un administrateur de l’organisation peut vous accorder la permission « Voir le dashboard ».')}</p><Link href={homePath(user?.permissions.filter((key) => key !== 'analytics.view'))} className="mt-3 inline-flex text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Aller à votre accueil')} →</Link></div>;
  if (isError || !data) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"><p>{t('Impossible de charger le tableau de bord.')}</p><button type="button" onClick={() => void refetch()} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-slate-900 dark:hover:bg-rose-500/10"><RotateCcw size={14} aria-hidden />{t('Réessayer')}</button></div>;

  // The score is the Reports page's, on the campaigns whose results are final (7 days after their last sending); the period's
  // other sent campaigns are "being measured" — said in the hero, never counted.
  const measured = data.kpis.targeted.value > 0;
  const pending = data.measurement?.pending ?? [];
  const observationDays = data.measurement?.observationDays ?? 7;
  const hidden = Boolean(data.privacy?.smallPopulation);
  const detailed = data.access?.detailed !== false;
  const hasData = measured || pending.length > 0;
  const reactions = summarizeReactions(data.behaviorBreakdown);
  const score = measured && !hidden ? data.kpis.awarenessScore.value : null;
  const rates = {
    sent: data.kpis.targeted.value, submissionRate: data.kpis.submissionRate.value, clickRate: data.kpis.clickRate.value, reportRate: data.kpis.reportRate.value,
    deltas: { submissionRate: data.kpis.submissionRate.delta, clickRate: data.kpis.clickRate.delta, reportRate: data.kpis.reportRate.delta },
  };
  const verdict = score === null ? null : buildVerdict(score, rates);
  // The same rates, as three figures with a change judged by what is good news for each (fewer clicks is good, fewer reports is not).
  const comparable = data.comparison?.available ?? true;
  const behaviors = score === null ? [] : behaviorFacts(comparable ? rates : { ...rates, deltas: undefined });
  const recommendations = buildRecommendations(data.recommendations, data.coverage);
  const scoreDelta = data.kpis.awarenessScore.delta;
  const trend = trendPhrase(scoreDelta ?? 0, (data.comparison?.available ?? true) && scoreDelta !== null, t(periodMeta.vs));
  const caption = t('{sent, plural, one {{sent} envoi mesuré} other {{sent} envois mesurés}} · {campaigns, plural, one {{campaigns} campagne} other {{campaigns} campagnes}} aux résultats définitifs sur {period}', { sent: data.kpis.targeted.value, campaigns: data.kpis.campaignCount.value, period: t(periodMeta.label) });
  const heroNotice: HeroNotice | null = hidden
    ? { title: t('Résultats masqués'), text: t('Moins de {min} personnes ont été testées sur la période : afficher leur score reviendrait à montrer des résultats individuels (seuil de confidentialité de l’organisation).', { min: data.privacy.minGroupSize }) }
    : !measured && pending.length > 0
      ? { title: t('Mesure en cours'), text: pendingSummary(pending), detail: measuringReason(observationDays), measuring: true }
      : null;
  const teams = data.humanRisk?.teams ?? [];
  const pilotage = <PilotageTiles coverage={data.coverage} training={data.training} humanRisk={data.humanRisk} showRisk={hasPermission('risk.view')} periodLabel={t(periodMeta.label)} />;

  return (
    <div className={`space-y-5 transition-opacity motion-reduce:transition-none ${isPlaceholderData ? 'opacity-60' : ''}`}>
      <QuickStartDialog
        // A welcome for an organisation that has not started yet — not for one that has been running campaigns for months but
        // never verified a domain (the rocket of the top bar opens the quick start at any time).
        open={canSetUp && nothingStarted && !dismissedWelcome && !data.onboarding.completed && !returnedToQuickStart}
        onStart={() => completeOnboarding.mutate()}
        onClose={dismissWelcome}
        starting={completeOnboarding.isPending}
      />
      <header data-tour="dash-header" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Tableau de bord')}</h2>
          <div className="mt-1">
            {/* The period every figure below covers, said in words — not only by the selected button. */}
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('Vigilance de vos équipes face au phishing, sur les {period} écoulés', { period: t(periodMeta.label) })}{data?.restrictedToGroups ? ` — ${t('résultats limités à vos groupes : {groups}', { groups: data.restrictedToGroups.join(', ') || t('aucun groupe') })}` : ''}.</p>
            <p className="mt-1.5"><HelpLink slug="lire-tableau-de-bord" label={t('Guide : lire le tableau de bord')} /></p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
          {/* The period comes first: it changes every figure of the page. The two actions follow, the export quieter than the creation. */}
          <div role="group" aria-label={t('Période')} className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {PERIODS.map((p) => <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)} className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold outline-offset-2 transition-colors focus-visible:outline-2 focus-visible:outline-violet-500 motion-reduce:transition-none ${period === p.id ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{t(p.label)}</button>)}
          </div>
          {canExport && measured && !hidden && <button type="button" onClick={() => exportPdf.mutate()} disabled={exportPdf.isPending} title={t('Le rapport PDF de la période, pour la direction')} className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-800"><Download size={15} aria-hidden />{exportPdf.isPending ? t('Génération…') : t('Exporter (PDF)')}</button>}
          {canCreate && !nothingStarted && <Link href="/campaigns?create=1" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950"><Plus size={16} aria-hidden />{t('Nouvelle campagne')}</Link>}
        </div>
      </header>

      <ActivationCard />

      {!hasData ? (
        <>
          {/* Nothing created yet: one card with the next step (and its one button). Otherwise what needs doing, then the
              period's empty answer — the header's "Nouvelle campagne" is the action, not a third button here. */}
          {nothingStarted ? <GettingStartedCard canCreate={canCreate} /> : <AttentionList items={attention} />}
          {/* Nobody tested in the period is itself the answer to "is the whole company covered?" — once there are people. */}
          {(data.coverage.population > 0 || data.training.assigned > 0) && pilotage}
          {!nothingStarted && <EmptyState icon={Target} title={t('Aucun résultat sur cette période')} description={period === '90d' ? t('Aucune campagne n’a été envoyée sur les 90 derniers jours.') : t('Aucune campagne n’a été envoyée sur cette période : élargissez-la pour voir vos résultats passés.')} />}
        </>
      ) : (
        <>
          <VigilanceHero score={score} verdict={verdict} trend={trend} caption={caption} notice={heroNotice} pendingNote={score !== null && pending.length > 0 ? pendingSummary(pending) : null} behaviors={behaviors} comparedTo={comparable ? t(periodMeta.vs) : undefined} />

          {/* What needs doing comes right after the state it follows from — before the indicators that explain it. */}
          <div className={`grid gap-5 ${teams.length > 0 ? 'lg:grid-cols-2' : ''}`}>
            {nothingStarted ? <GettingStartedCard canCreate={canCreate} /> : <AttentionList items={attention} recommendations={recommendations} />}
            <TeamsToWatch teams={teams} minGroupSize={data.privacy?.minGroupSize} />
          </div>

          {pilotage}

          {/* Under the confidentiality threshold the API sent no breakdown nor curve: the hero says why, no empty chart repeats it. */}
          {/* Withheld for this reader, not empty: one card says so, instead of "no campaign" beside a score (U1). */}
          {!detailed && <RestrictedDetails canCampaigns={canCampaigns} canReports={hasPermission('reports.view')} />}

          {measured && !hidden && detailed && (
            <div className="grid gap-5 lg:grid-cols-2">
              <ReactionWaffle summary={reactions} submissionRate={data.kpis.submissionRate.value} />
              <ScoreTimeline points={data.scoreTrend} />
            </div>
          )}

          {detailed && <RecentCampaigns campaigns={data.recentCampaigns} />}
        </>
      )}
    </div>
  );
}
