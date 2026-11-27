"use client";

import Link from 'next/link';
import { Activity, Gauge, Info, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEntitlements } from '../../lib/entitlements';
import { useToast } from '../../lib/toast-context';
import { type GroupRow, type Overview, type RiskPeriodKey } from '../../lib/risk';
import { EmptyState } from '../analytics/EmptyState';
import { BehaviorComparison } from './BehaviorComparison';
import { CoverageCard } from './CoverageCard';
import { MaturityChart } from './MaturityChart';
import { MaturityHero } from './MaturityHero';
import { MeasurementQuality } from './MeasurementQuality';
import { PrivacyNote } from './PrivacyNote';
import { PriorityActions } from './PriorityActions';
import { RiskControls, type RecalcState } from './RiskControls';
import { GroupActions } from './group/GroupActions';
import { GroupBehaviors } from './group/GroupBehaviors';
import { GroupDiagnostic } from './group/GroupDiagnostic';
import { GroupEvolution } from './group/GroupEvolution';
import { GroupTrust } from './group/GroupTrust';
import { ScoreExplanationModal } from './ScoreExplanationModal';
import { FOCUS, PANEL, SectionHeader } from './risk-ui';

/** A recalculation that has not changed the server's « calculated at » after this long is reported as slow — said, never faked as done. */
const RECALC_SLOW_AFTER_MS = 45_000;

function Skeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Chargement du risque humain">
      {[64, 250, 330, 260].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ height: h }} />)}
    </div>
  );
}

/**
 * The whole Human Risk dashboard, for the organisation (groupId null) or for one group, as four questions in the order a decision is taken:
 *   A. Où en sommes-nous ?  the maturity, its band, where it comes from, how it moved
 *   B. Pourquoi ?           the four behaviours behind it
 *   C. Que faire ?          the priority actions
 *   D. Peut-on s’y fier ?   how far the measure can be trusted
 * Nothing here calculates a score, a threshold or a privacy rule: the server decides, the page says it.
 */
export function RiskDashboard({ groupId, onGroupChange, heading }: { groupId: string | null; onGroupChange?: (id: string | null) => void; /** The page's own title, given who the figures are about (null while loading): a group's page is titled by the group. */ heading?: (group: { id: string; name: string } | null) => ReactNode }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { hasFeature } = useEntitlements();
  const detailIncluded = hasFeature('risk.detail');
  const [period, setPeriod] = useState<RiskPeriodKey>('90d');
  const [explain, setExplain] = useState(false);
  // A recalculation in flight: what the server said was the last calculation when it was requested. Done = the server's own date has moved.
  const [recalcRequest, setRecalcRequest] = useState<{ from: string | null; at: number; slow: boolean } | null>(null);
  const [recalcError, setRecalcError] = useState<string | null>(null);

  // Signing in refreshes the scores in the background (API: RiskQueueService.refreshOnSignIn). If the page opens on a reading
  // older than that refresh window, it checks again every 10 s for a minute and a half, so the new scores appear on their own.
  const [openedAt] = useState(() => Date.now());
  const { data, isLoading, isError, refetch } = useQuery<Overview>({
    queryKey: ['risk', 'overview', period, groupId],
    // A group has its own route: the same figures as the overview, plus who the group is.
    queryFn: () => apiFetch(groupId ? `/risk/groups/${groupId}?period=${period}` : `/risk/overview?period=${period}`),
    refetchInterval: (query) => {
      if (recalcRequest && query.state.data?.calculatedAt === recalcRequest.from && !recalcRequest.slow) return 2_000;
      const calculatedAt = query.state.data?.calculatedAt;
      if (!calculatedAt || Date.now() - openedAt > 90_000) return false;
      return Date.now() - new Date(calculatedAt).getTime() > 30 * 60_000 ? 10_000 : false;
    },
  });
  // The organisation's maturity, to set a group against: the same reading as the organisation's own page, shared in the cache.
  const groupScope = data?.scope === 'GROUP' && !data.suppressed && !data.lite;
  const { data: organization } = useQuery<Overview>({ queryKey: ['risk', 'overview', period, null], queryFn: () => apiFetch(`/risk/overview?period=${period}`), enabled: groupScope, retry: false });
  const organizationMaturity = organization && !organization.suppressed ? organization.maturity?.value ?? null : null;
  const { data: groupList = [] } = useQuery<GroupRow[]>({ queryKey: ['risk', 'groups'], queryFn: () => apiFetch('/risk/groups'), enabled: Boolean(onGroupChange) && detailIncluded });

  const recalculate = useMutation({
    mutationFn: () => apiFetch('/risk/recalculate', { method: 'POST' }),
    onMutate: () => setRecalcError(null),
    onSuccess: () => {
      const request = { from: data?.calculatedAt ?? null, at: Date.now(), slow: false };
      setRecalcRequest(request);
      void queryClient.invalidateQueries({ queryKey: ['risk'] });
      setTimeout(() => setRecalcRequest((current) => (current && current.at === request.at ? { ...current, slow: true } : current)), RECALC_SLOW_AFTER_MS);
    },
    onError: (cause) => {
      const message = cause instanceof Error ? cause.message : 'Recalcul impossible';
      setRecalcError(message);
      toast.error(`Recalcul impossible : ${message}`);
    },
  });

  const recalcState: RecalcState = recalculate.isPending
    ? { status: 'running' }
    : recalcError
      ? { status: 'error', message: recalcError }
      : recalcRequest && data?.calculatedAt !== recalcRequest.from
        ? { status: 'done' }
        : recalcRequest
          ? recalcRequest.slow ? { status: 'slow' } : { status: 'running' }
          : { status: 'idle' };
  const minGroupSize = data?.minGroupSize ?? 5;
  const collective = Boolean(data && !data.suppressed && data.state !== 'NO_DATA' && data.maturity);

  const controls = (
    <RiskControls
      period={period}
      onPeriod={setPeriod}
      groupId={groupId}
      onGroupChange={detailIncluded ? onGroupChange : undefined}
      groups={groupList}
      calculatedAt={data?.calculatedAt ?? null}
      canRecalculate={hasPermission('risk.manage')}
      recalc={recalcState}
      onRecalculate={() => recalculate.mutate()}
      canReport={detailIncluded && collective}
    />
  );

  const head = heading ? heading(data?.group ?? null) : null;
  if (isLoading) return <div className="space-y-5">{head}<Skeleton /></div>;
  if (isError || !data) {
    return (
      <div className="space-y-5">{head}<div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
        Impossible de charger le risque humain.{' '}
        <button onClick={() => void refetch()} className="font-semibold underline">Réessayer</button>
      </div></div>
    );
  }

  // Nothing collective may be shown: said as such — never an empty chart, never a figure that would be a few people.
  if (data.suppressed) {
    const complement = data.suppressedReason === 'COMPLEMENT';
    return (
      <div className="space-y-5">
        {head}
        {controls}
        <EmptyState
          icon={Users}
          title={complement ? 'Groupe non affiché' : 'Données insuffisantes pour établir une mesure fiable'}
          description={complement ? data.executiveSummary : `Avec moins de ${minGroupSize} personnes mesurées, un score collectif désignerait presque quelqu’un : il n’est donc pas affiché. Il apparaîtra dès que ${minGroupSize} personnes auront été mesurées.`}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {!complement && <Link href="/campaigns?create=1" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Lancer une simulation</Link>}
              {data.individualAccess && <Link href="/risk/employees" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">Voir l’accompagnement individuel</Link>}
            </div>
          }
        />
        <CoverageCard coverage={data.coverage} minGroupSize={minGroupSize} />
        <PrivacyNote minGroupSize={minGroupSize} />
      </div>
    );
  }

  if (data.state === 'NO_DATA' || !data.maturity) {
    return (
      <div className="space-y-5">
        {head}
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

  const trend = (
    <section aria-labelledby="risk-trend-title" className="space-y-3">
      <h4 id="risk-trend-title" className="sr-only">Évolution de la maturité</h4>
      <MaturityChart series={data.series} markers={data.markers} period={period} />
    </section>
  );

  // The global maturity and its trend: all an organisation without `risk.detail` receives (the server sends nothing else). The rest is explained, not hidden.
  if (data.lite) {
    return (
      <div className="space-y-8">
        {head}
        {controls}
        <section aria-labelledby="risk-now" className="space-y-3">
          <SectionHeader id="risk-now" title="Où en sommes-nous ?" lead="La maturité cyber humaine de l’organisation et son évolution sur la période choisie." />
          <MaturityHero overview={data} period={period} />
          {trend}
        </section>
        <section className={`${PANEL} border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50/60 p-6 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900`} aria-label="Ce que Pro ajoute">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">Inclus dans l’offre Pro</p>
          <h3 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">Du niveau de maturité à l’action</h3>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Votre maturité dit où vous en êtes. Pro dit quoi faire : les quatre comportements qui la composent, les actions classées par priorité avec leur raison chiffrée, l’accompagnement individuel, les groupes, et le rapport pour la direction.</p>
          <Link href="/settings/organization/subscription#offres" className="mt-4 inline-flex min-h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white hover:bg-indigo-500">Comparer les offres</Link>
        </section>
        <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
      </div>
    );
  }

  const footer = (
    <>
      <nav aria-label="Aller plus loin" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs">
        <span className="mr-2 font-medium text-slate-600 dark:text-slate-400">Aller plus loin</span>
        {[
          ...(data.individualAccess ? [{ href: data.scope === 'GROUP' && groupId ? `/risk/employees?groupId=${encodeURIComponent(groupId)}` : '/risk/employees', label: data.scope === 'GROUP' ? 'Accompagnement individuel du groupe' : 'Accompagnement individuel' }] : []),
          { href: '/risk/groups', label: data.scope === 'GROUP' ? 'Tous les groupes' : 'Groupes' },
          { href: '/risk/actions', label: 'Toutes les actions' },
          { href: '/risk/exposure', label: 'Fuites de données' },
        ].map((l) => <Link key={l.href} href={l.href} className={`inline-flex min-h-9 items-center rounded-lg px-2.5 font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{l.label}</Link>)}
      </nav>

      <div className="space-y-3">
        <PrivacyNote minGroupSize={minGroupSize} />
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
          <Activity size={12} aria-hidden />{data.model.name} · calculé le {data.calculatedAt ? new Date(data.calculatedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '—'}
          <button type="button" onClick={() => setExplain(true)} className={`inline-flex min-h-9 items-center gap-1 rounded px-1 font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}><Info size={11} aria-hidden />Comment est calculée la maturité ?</button>
        </p>
      </div>
      <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
    </>
  );

  // One group: its own reading, in the order a decision is taken — the diagnosis, the behaviours behind it, how it moves, what to do, how far to trust it.
  if (data.scope === 'GROUP' && groupId) {
    return (
      <div className="space-y-10">
        {head}
        {controls}

        <section aria-labelledby="group-now" className="space-y-3">
          <SectionHeader id="group-now" title="Où en est ce groupe ?" lead="Le niveau de maturité, ce qu’il signifie et la confiance à lui accorder." />
          <GroupDiagnostic overview={data} period={period} organizationMaturity={organizationMaturity} />
        </section>

        {data.behaviors && (
          <section id="comportements" aria-labelledby="group-why" className="scroll-mt-24">
            <SectionHeader id="group-why" title="Quels comportements ?" lead="Les comportements qui composent la maturité, sur une même échelle de 0 à 100 : ce qui est solide, ce qui est à renforcer, ce qui ne peut pas encore être affiché." />
            <GroupBehaviors behaviors={data.behaviors} groupId={groupId} minGroupSize={minGroupSize} />
          </section>
        )}

        <section aria-labelledby="group-trend" className="scroll-mt-24">
          <SectionHeader id="group-trend" title="Comment évolue-t-elle ?" lead="La maturité du groupe mesure après mesure, sur la période choisie." />
          <GroupEvolution series={data.series} markers={data.markers} period={period} minGroupSize={minGroupSize} />
        </section>

        <section aria-labelledby="group-do" className="scroll-mt-24">
          <SectionHeader id="group-do" title="Que faire maintenant ?" lead="Les actions recommandées pour ce groupe, de la première à faire aux suivantes." />
          <GroupActions actions={data.priorityActions} groupId={groupId} individualAccess={data.individualAccess} lowReliability={data.maturity?.reliability.level === 'LOW' || data.maturity?.reliability.level === 'NONE'} />
        </section>

        <section id="qualite-mesure" aria-labelledby="group-trust" className="scroll-mt-24">
          <SectionHeader id="group-trust" title="Peut-on s’y fier ?" lead="Ce que le score est, sa fiabilité, ce qui est affiché et ce qui rendrait la mesure plus solide." />
          <GroupTrust overview={data} />
        </section>

        {footer}
      </div>
    );
  }

  return (
    <div className="space-y-9">
      {head}
      {controls}

      <section aria-labelledby="risk-now" className="space-y-3">
        <SectionHeader id="risk-now" title="Où en sommes-nous ?" lead={data.scope === 'GROUP' ? 'La maturité cyber humaine du groupe et son évolution sur la période choisie.' : 'La maturité cyber humaine de l’organisation et son évolution sur la période choisie.'} />
        <MaturityHero overview={data} period={period} />
        {trend}
      </section>

      {data.behaviors && (
        <section id="comportements" aria-labelledby="risk-why" className="scroll-mt-24">
          <SectionHeader id="risk-why" title="Pourquoi ?" lead="Les quatre comportements qui composent la maturité : où elle se joue, ce qui a été observé, qui est mesuré." />
          <BehaviorComparison behaviors={data.behaviors} minGroupSize={minGroupSize} />
        </section>
      )}

      <section aria-labelledby="risk-do" className="scroll-mt-24">
        <SectionHeader id="risk-do" title="Que faire maintenant ?" lead={data.scope === 'GROUP' ? 'Les actions recommandées pour ce groupe, avec les chiffres qui les justifient.' : 'Les actions à mener, de la plus urgente à la moins urgente, avec la raison chiffrée de chacune.'} />
        <PriorityActions scope={data.scope} groupActions={data.priorityActions} />
      </section>

      <section id="qualite-mesure" aria-labelledby="risk-trust" className="scroll-mt-24">
        <SectionHeader id="risk-trust" title="Peut-on s’y fier ?" lead="La fiabilité de la mesure, ce qui l’explique, et ce qui la rendrait plus solide." />
        <MeasurementQuality overview={data} />
      </section>

      <nav aria-label="Aller plus loin" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs">
        <span className="mr-2 font-medium text-slate-600 dark:text-slate-400">Aller plus loin</span>
        {[
          ...(data.individualAccess ? [{ href: '/risk/employees', label: 'Accompagnement individuel' }] : []),
          { href: '/risk/groups', label: 'Groupes' },
          { href: '/risk/actions', label: 'Toutes les actions' },
          { href: '/risk/exposure', label: 'Fuites de données' },
        ].map((l) => <Link key={l.href} href={l.href} className={`inline-flex min-h-9 items-center rounded-lg px-2.5 font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{l.label}</Link>)}
      </nav>

      <div className="space-y-3">
        <PrivacyNote minGroupSize={minGroupSize} />
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
          <Activity size={12} aria-hidden />{data.model.name} · calculé le {data.calculatedAt ? new Date(data.calculatedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '—'}
          <button type="button" onClick={() => setExplain(true)} className={`inline-flex items-center gap-1 rounded font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}><Info size={11} aria-hidden />Comment est calculée la maturité ?</button>
        </p>
      </div>
      <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
    </div>
  );
}
