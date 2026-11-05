"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Gauge, GraduationCap, Info, Megaphone, RefreshCw, ShieldCheck, Users, X } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { RISK_PERIODS, formatShortDate, type GroupRow, type Overview, type RiskLevel, type RiskPeriodKey } from '../../lib/risk';
import { EmptyState } from '../analytics/EmptyState';
import { ActionCenterSummary } from './ActionCenterSummary';
import { DimensionBars } from './DimensionBars';
import { DistributionBars } from './DistributionBars';
import { DriverList } from './DriverList';
import { PrivacyNote } from './PrivacyNote';
import { RecommendationCard } from './RecommendationCard';
import { RiskHero } from './RiskHero';
import { RiskKpi } from './RiskKpi';
import { RiskTrendChart } from './RiskTrendChart';
import { ScoreExplanationModal } from './ScoreExplanationModal';

const Card = ({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const ONBOARDING_KEY = 'risk:onboarding-dismissed';
const readOnboardingDismissed = () => {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(ONBOARDING_KEY) === '1'; } catch { return false; }
};

/** Proactive, dismiss-once explanation of the three terms a first-time viewer has no reason to already
 * know (confiance, tendance, priorité ≠ risque) — today the only explanation lived behind an opt-in
 * click on "Comment est calculé ce score ?", which a new user has no particular reason to click. */
function OnboardingBanner({ onExplain, onDismiss }: { onExplain: () => void; onDismiss: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-xs text-violet-800 dark:border-violet-800 dark:bg-violet-500/10 dark:text-violet-300">
      <Info size={16} className="mt-0.5 shrink-0" />
      <div className="flex-1 space-y-1">
        <p><strong>Confiance</strong> dit si le score s’appuie sur assez de simulations pour être fiable. <strong>Tendance</strong> compare la période à il y a 30 jours. Dans le centre d’actions, la <strong>priorité</strong> met en avant ce qui mérite d’être traité en premier — ce n’est pas la même chose qu’un score de risque élevé.</p>
        <button onClick={onExplain} className="font-semibold underline hover:no-underline">Voir le détail du calcul</button>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Fermer cette explication" className="shrink-0 rounded p-0.5 text-violet-500 hover:text-violet-700 dark:text-violet-300"><X size={15} /></button>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement du risque humain">
      {[200, 110, 260].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ height: h }} />)}
    </div>
  );
}

/** The whole Human Risk dashboard, for the organisation (groupId null) or for one group. */
export function RiskDashboard({ groupId, onGroupChange }: { groupId: string | null; onGroupChange?: (id: string | null) => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [period, setPeriod] = useState<RiskPeriodKey>('90d');
  // The period never changes the current score: it sets the window the changes and the curve are compared over.
  const periodLabel = { '30d': '30 jours', '90d': '90 jours', '180d': '180 jours', '1y': '1 an' }[period];
  const deltaPeriod = `en ${periodLabel}`;
  const [explain, setExplain] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(readOnboardingDismissed);
  const dismissOnboarding = () => {
    setOnboardingDismissed(true);
    try { window.localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* private mode: it just reappears next visit */ }
  };

  // Signing in refreshes the scores in the background (API: RiskQueueService.refreshOnSignIn). If the page opens on a reading
  // older than that refresh window, it checks again every 10 s for a minute and a half, so the new scores appear on their own.
  const [openedAt] = useState(() => Date.now());
  const { data, isLoading, isError, refetch } = useQuery<Overview>({
    queryKey: ['risk', 'overview', period, groupId],
    queryFn: () => apiFetch(`/risk/overview?period=${period}${groupId ? `&groupId=${groupId}` : ''}`),
    refetchInterval: (query) => {
      const calculatedAt = query.state.data?.calculatedAt;
      if (!calculatedAt || Date.now() - openedAt > 90_000) return false;
      return Date.now() - new Date(calculatedAt).getTime() > 30 * 60_000 ? 10_000 : false;
    },
  });
  const { data: groupList = [] } = useQuery<GroupRow[]>({ queryKey: ['risk', 'groups'], queryFn: () => apiFetch('/risk/groups'), enabled: Boolean(onGroupChange) });

  const recalculate = useMutation({
    mutationFn: () => apiFetch('/risk/recalculate', { method: 'POST' }),
    onSuccess: () => {
      toast.success('Recalcul demandé — les scores se mettent à jour dans quelques instants.');
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['risk'] }), 4000);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Recalcul impossible'),
  });
  const dismiss = useMutation({
    mutationFn: (id: string) => apiFetch(`/risk/recommendations/${id}/dismiss`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['risk'] }),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const canManage = hasPermission('risk.manage');
  const goToEmployees = (level: RiskLevel | 'UNMEASURED') => router.push(`/risk/employees?level=${level}${groupId ? `&groupId=${groupId}` : ''}`);

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {onGroupChange && groupList.length > 0 && (
        <select value={groupId ?? ''} onChange={(e) => onGroupChange(e.target.value || null)} aria-label="Filtrer par groupe" className="h-9 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <option value="">Toute l’organisation</option>
          {groupList.map((g) => <option key={g.groupId} value={g.groupId}>{g.name}</option>)}
        </select>
      )}
      <div className="flex items-center gap-2">
        <span id="risk-period-label" className="text-xs text-slate-500 dark:text-slate-400">Comparer sur</span>
        <div className="flex gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900" role="group" aria-labelledby="risk-period-label">
          {RISK_PERIODS.map((p) => (
            <button key={p.key} type="button" onClick={() => setPeriod(p.key)} aria-pressed={period === p.key} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${period === p.key ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>{p.label}</button>
          ))}
        </div>
      </div>
      {canManage && (
        <button type="button" onClick={() => recalculate.mutate()} disabled={recalculate.isPending} title="Recalcule tous les scores à partir des derniers résultats" className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
          <RefreshCw size={13} aria-hidden className={recalculate.isPending ? 'animate-spin motion-reduce:animate-none' : ''} />{recalculate.isPending ? 'Recalcul…' : 'Recalculer'}
        </button>
      )}
    </div>
  );

  if (isLoading) return <Skeleton />;
  if (isError || !data) {
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
        Impossible de charger le risque humain.{' '}
        <button onClick={() => refetch()} className="font-semibold underline">Réessayer</button>
      </div>
    );
  }

  if (data.suppressed) {
    return (
      <div className="space-y-4">
        {controls}
        <EmptyState icon={Users} title="Groupe trop petit pour afficher un score" description={`Pour protéger les personnes, aucun score n’est affiché pour un groupe de moins de ${data.minGroupSize ?? 5} employés mesurés (seuil réglé dans Paramètres → Human Risk).`} />
      </div>
    );
  }

  if (data.state === 'NO_DATA' || !data.hero || data.hero.score === null) {
    return (
      <div className="space-y-4">
        {controls}
        <EmptyState
          icon={Gauge}
          title="Pas assez de données pour le moment"
          description="Lancez votre première simulation de phishing pour commencer à mesurer le risque comportemental. Aucun score n’est affiché tant qu’il n’y a rien à mesurer."
          action={<Link href="/campaigns?create=1" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Lancer une simulation</Link>}
        />
      </div>
    );
  }

  const k = data.kpis!;
  const rest = data.recommendations.filter((r) => !data.priorityActions.some((p) => p.ruleCode === r.ruleCode));

  const measuredPoints = data.series.filter((p) => p.score !== null).length;

  return (
    <div className="space-y-5">
      {controls}
      <RiskHero overview={data} onExplain={() => setExplain(true)} periodLabel={periodLabel} />

      {!onboardingDismissed && <OnboardingBanner onExplain={() => setExplain(true)} onDismiss={dismissOnboarding} />}

      {/* The headline score is the hero above: these are the four readings behind it, each with its own comparison. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <RiskKpi label="Risque phishing" value={k.phishing.value} unit="/100" delta={k.phishing.delta} deltaUnit=" pts" deltaPeriod={deltaPeriod} icon={ShieldCheck} />
        <RiskKpi label="Taux de signalement (90 j)" value={k.reportingRate.value} unit=" %" delta={k.reportingRate.delta} deltaUnit=" pts" deltaPeriod={deltaPeriod} icon={Megaphone} higherIsBetter />
        <RiskKpi label="Couverture de mesure" value={k.coverage.value} unit=" %" delta={k.coverage.delta} deltaUnit=" pts" deltaPeriod={deltaPeriod} icon={Users} higherIsBetter />
        <RiskKpi label="Effet des formations" value={k.trainingEffectiveness?.averageReduction ?? null} unit=" pts" icon={GraduationCap} higherIsBetter hint={k.trainingEffectiveness && k.trainingEffectiveness.measured > 0 ? `Baisse moyenne du risque après une formation (${k.trainingEffectiveness.measured} mesure${k.trainingEffectiveness.measured > 1 ? 's' : ''} fiable${k.trainingEffectiveness.measured > 1 ? 's' : ''})` : 'Pas encore mesurable'} />
      </div>

      {/* The overview stays short: the full list of actions (and the simulator) lives on its own page. */}
      {data.scope === 'ORGANIZATION' && <ActionCenterSummary />}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Ce qui pèse sur le risque" subtitle="Contribution au score, en points">
          <DriverList drivers={data.topRiskDrivers} mode="risk" empty="Aucun facteur de risque marquant." />
        </Card>
        <Card title="Ce qui le fait baisser" subtitle="Comportements qui réduisent le risque observé">
          <DriverList drivers={data.positiveSignals} mode="positive" empty="Pas encore de signal positif mesurable." />
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Répartition par niveau" subtitle={data.individualAccess ? 'Cliquez sur un niveau pour voir les personnes concernées.' : 'Employés mesurés, par niveau de risque.'}>
          {data.distribution && <DistributionBars counts={data.distribution.counts} percent={data.distribution.percent} onSelect={data.individualAccess ? goToEmployees : undefined} />}
        </Card>
        <Card title="Dimensions du risque" subtitle="Chaque dimension va de 0 (faible) à 100 (élevé). « Non mesurée » : aucune donnée, pas un zéro.">
          {data.dimensions && <DimensionBars dimensions={data.dimensions} />}
        </Card>
      </div>

      {/* Less than two measures draw no curve: said in one line instead of an empty chart. */}
      {measuredPoints < 2 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-5 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400"><span className="font-semibold text-slate-700 dark:text-slate-300">Évolution du risque humain : </span>{measuredPoints === 0 ? `pas encore de mesure sur les ${periodLabel} choisis.` : 'une seule mesure pour l’instant — la courbe apparaîtra avec la prochaine.'}</p>
      ) : (
        <Card title="Évolution du risque humain" subtitle={`Sur ${periodLabel}. Plus le score est bas, mieux c’est ; les bandes de couleur sont les niveaux de risque.`}>
          <RiskTrendChart series={data.series} markers={data.markers} />
        </Card>
      )}

      {data.scope === 'GROUP' && (
        <Card title="Actions recommandées" subtitle="Règles explicables : chaque recommandation indique les chiffres qui la déclenchent.">
          {data.recommendations.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">Aucune action prioritaire pour le moment.</p>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {data.priorityActions.map((r, i) => <RecommendationCard key={r.ruleCode} rec={r} rank={i + 1} onDismiss={canManage && r.id ? () => dismiss.mutate(r.id!) : undefined} />)}
              {rest.map((r) => <RecommendationCard key={r.ruleCode} rec={r} onDismiss={canManage && r.id ? () => dismiss.mutate(r.id!) : undefined} />)}
            </div>
          )}
        </Card>
      )}

      <PrivacyNote />
      <p className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400"><Activity size={12} aria-hidden />{data.model.name} · scores calculés le {data.calculatedAt ? new Date(data.calculatedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : formatShortDate(data.calculatedAt)} — mis à jour à chaque connexion, chaque nuit et après chaque campagne.</p>
      <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
    </div>
  );
}
