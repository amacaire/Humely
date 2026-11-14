"use client";

import Link from 'next/link';
import { Activity, Gauge, Info, RefreshCw, Users } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEntitlements } from '../../lib/entitlements';
import { useToast } from '../../lib/toast-context';
import { RISK_PERIODS, type GroupRow, type Overview, type RiskPeriodKey } from '../../lib/risk';
import { EmptyState } from '../analytics/EmptyState';
import { ActionCenterSummary } from './ActionCenterSummary';
import { BehaviorGrid } from './BehaviorGrid';
import { CoverageCard } from './CoverageCard';
import { PrivacyNote } from './PrivacyNote';
import { ReportButton } from './ReportButton';
import { RiskHero } from './RiskHero';
import { RiskTrendChart } from './RiskTrendChart';
import { ScoreExplanationModal } from './ScoreExplanationModal';

const Card = ({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
    <div className="mb-3">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
      {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
    </div>
    {children}
  </section>
);

function Skeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement du risque humain">
      {[200, 220, 260].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ height: h }} />)}
    </div>
  );
}

/** The whole Human Risk dashboard, for the organisation (groupId null) or for one group: the maturity, the four behaviours behind it, where it is going, how far to trust it, what to do first. */
export function RiskDashboard({ groupId, onGroupChange }: { groupId: string | null; onGroupChange?: (id: string | null) => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { hasFeature } = useEntitlements();
  const detailIncluded = hasFeature('risk.detail');
  const [period, setPeriod] = useState<RiskPeriodKey>('90d');
  // The period never changes the current maturity: it sets the window the evolution and the curve are compared over.
  const periodLabel = { '30d': '30 jours', '90d': '90 jours', '180d': '180 jours', '1y': '1 an' }[period];
  const [explain, setExplain] = useState(false);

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
  const { data: groupList = [] } = useQuery<GroupRow[]>({ queryKey: ['risk', 'groups'], queryFn: () => apiFetch('/risk/groups'), enabled: Boolean(onGroupChange) && detailIncluded });

  const recalculate = useMutation({
    mutationFn: () => apiFetch('/risk/recalculate', { method: 'POST' }),
    onSuccess: () => {
      toast.success('Recalcul demandé — les scores se mettent à jour dans quelques instants.');
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['risk'] }), 4000);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Recalcul impossible'),
  });
  const canManage = hasPermission('risk.manage');
  const minGroupSize = data?.minGroupSize ?? 5;

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {onGroupChange && detailIncluded && groupList.length > 0 && (
        <select value={groupId ?? ''} onChange={(e) => onGroupChange(e.target.value || null)} aria-label="Filtrer par groupe" className="h-9 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <option value="">Toute l’organisation</option>
          {groupList.map((g) => <option key={g.groupId} value={g.groupId}>{g.name}</option>)}
        </select>
      )}
      <div className="flex items-center gap-2">
        <span id="risk-period-label" className="text-xs text-slate-500 dark:text-slate-400">Évolution sur</span>
        <div className="flex gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900" role="group" aria-labelledby="risk-period-label">
          {RISK_PERIODS.map((p) => (
            <button key={p.key} type="button" onClick={() => setPeriod(p.key)} aria-pressed={period === p.key} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${period === p.key ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{p.label}</button>
          ))}
        </div>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {detailIncluded && data && !data.suppressed && data.state !== 'NO_DATA' && <ReportButton period={period} groupId={groupId} />}
        {canManage && (
          <button type="button" onClick={() => recalculate.mutate()} disabled={recalculate.isPending} title="Recalcule tous les scores à partir des derniers résultats" className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
            <RefreshCw size={13} aria-hidden className={recalculate.isPending ? 'animate-spin motion-reduce:animate-none' : ''} />{recalculate.isPending ? 'Recalcul…' : 'Recalculer'}
          </button>
        )}
      </div>
    </div>
  );

  if (isLoading) return <Skeleton />;
  if (isError || !data) {
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
        Impossible de charger le risque humain.{' '}
        <button onClick={() => void refetch()} className="font-semibold underline">Réessayer</button>
      </div>
    );
  }

  // Nothing collective may be shown: said as such — never an empty chart, never a figure that would be a few people.
  if (data.suppressed) {
    const complement = data.suppressedReason === 'COMPLEMENT';
    return (
      <div className="space-y-4">
        {controls}
        <EmptyState
          icon={Users}
          title={complement ? 'Groupe non affiché' : 'Données insuffisantes pour établir une mesure fiable'}
          description={data.executiveSummary}
          action={data.individualAccess ? <Link href="/risk/employees" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Voir l’accompagnement individuel</Link> : undefined}
        />
        <CoverageCard coverage={data.coverage} minGroupSize={minGroupSize} />
        <PrivacyNote minGroupSize={minGroupSize} />
      </div>
    );
  }

  if (data.state === 'NO_DATA' || !data.maturity) {
    return (
      <div className="space-y-4">
        {controls}
        <EmptyState
          icon={Gauge}
          title="Pas assez de données pour le moment"
          description="Lancez votre première simulation de phishing pour commencer à mesurer. Aucune maturité n’est affichée tant qu’il n’y a rien à mesurer."
          action={<Link href="/campaigns?create=1" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Lancer une simulation</Link>}
        />
      </div>
    );
  }

  // The global maturity and its trend: all an organisation without `risk.detail` receives (the server sends nothing else). The rest is explained, not hidden.
  if (data.lite) {
    return (
      <div className="space-y-5">
        {controls}
        <RiskHero overview={data} periodLabel={periodLabel} />
        <Card title="Évolution de la maturité" subtitle="Sur la période choisie">
          <RiskTrendChart series={data.series} height={220} />
        </Card>
        <section className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50/60 p-6 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900" aria-label="Ce que Pro ajoute">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">Inclus dans l’offre Pro</p>
          <h3 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">Du niveau de maturité à l’action</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Votre maturité dit où vous en êtes. Pro dit quoi faire : les quatre comportements qui la composent, les actions classées par priorité avec leur raison chiffrée, l’accompagnement individuel, les groupes, et le rapport pour la direction.</p>
          <Link href="/settings/organization/subscription#offres" className="mt-4 inline-flex min-h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500">Comparer les offres</Link>
        </section>
        <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
      </div>
    );
  }

  const measuredPoints = data.series.filter((p) => p.maturity !== null).length;

  return (
    <div className="space-y-5">
      {controls}
      <RiskHero overview={data} periodLabel={periodLabel} />
      {data.behaviors && <BehaviorGrid behaviors={data.behaviors} minGroupSize={minGroupSize} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {/* Less than two measures draw no curve: said in one line instead of an empty chart. */}
          {measuredPoints < 2 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 px-5 py-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400"><span className="font-semibold text-slate-700 dark:text-slate-300">Évolution de la maturité : </span>{measuredPoints === 0 ? 'pas encore de mesure sur cette période.' : 'une seule mesure sur cette période. La courbe apparaîtra avec la prochaine campagne terminée.'}</p>
          ) : (
            <Card title="Évolution de la maturité" subtitle={`Sur ${periodLabel}. Plus la courbe est haute, mieux c’est ; les bandes sont les trois niveaux.`}>
              <RiskTrendChart series={data.series} markers={data.markers} />
            </Card>
          )}
          {data.scope === 'ORGANIZATION' ? <ActionCenterSummary /> : (
            <Card title="Actions recommandées pour ce groupe" subtitle="Chaque recommandation indique les chiffres qui la déclenchent.">
              {data.priorityActions.length === 0 ? <p className="py-3 text-xs text-slate-500 dark:text-slate-400">Aucune action prioritaire pour le moment.</p> : (
                <ol className="space-y-3">
                  {data.priorityActions.map((r, i) => (
                    <li key={r.ruleCode} className="text-xs leading-5"><span className="mr-1.5 font-bold text-slate-400">{i + 1}.</span><Link href={r.action.href} className="font-semibold text-slate-800 hover:text-violet-700 dark:text-slate-200 dark:hover:text-violet-300">{r.title}</Link><span className="block pl-5 text-slate-500 dark:text-slate-400">{r.reason}</span></li>
                  ))}
                </ol>
              )}
            </Card>
          )}
        </div>
        <aside className="space-y-5" aria-label="Qualité de la mesure">
          <CoverageCard coverage={data.coverage} minGroupSize={minGroupSize} />
        </aside>
      </div>

      <PrivacyNote minGroupSize={minGroupSize} />
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
        <Activity size={12} aria-hidden />{data.model.name} · calculé le {data.calculatedAt ? new Date(data.calculatedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '—'}
        <button type="button" onClick={() => setExplain(true)} className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline dark:text-violet-300"><Info size={11} aria-hidden />Comment est calculée la maturité ?</button>
      </p>
      <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
    </div>
  );
}
