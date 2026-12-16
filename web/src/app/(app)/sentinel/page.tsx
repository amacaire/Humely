"use client";

import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Cloud, RefreshCw, Server } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { cardClass, ConnectFirst, ControlChip, LoadError, Loading, PageHeader, SeverityChip } from '../../../components/sentinel/ui';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { connectionHealth, DATASET_LABEL, dateTime, errorMessage, POLICY_LABEL, POSTURE_META, rateLabel, RECOMMENDATION_STATUS_LABEL, SEVERITIES, SEVERITY_META, toneChip, type Metrics, type Overview } from '../../../lib/sentinel';

function Definition({ definition }: { definition?: { formula: string; population: string } }) {
  if (!definition) return null;
  return (
    <details className="mt-2 text-xs text-slate-500 dark:text-slate-400">
      <summary className="cursor-pointer font-medium hover:underline">Comment c’est calculé</summary>
      <p className="mt-1">{definition.formula}</p>
      <p className="mt-1">{definition.population}</p>
    </details>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: React.ReactNode; sub?: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{value}</p>
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
    </>
  );
  return href ? <Link href={href} className="block rounded-xl p-2 -m-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">{body}</Link> : <div>{body}</div>;
}

/** Two lines over time, on the same axis: open critical and high findings, and accounts without MFA. No smoothing, no decoration. */
function TrendChart({ points }: { points: Array<{ day: string; metrics: Metrics }> }) {
  if (points.length < 2) return <p className="text-sm text-slate-500 dark:text-slate-400">L’évolution apparaîtra après plusieurs jours de collecte.</p>;
  const W = 640;
  const H = 150;
  const pad = 24;
  const series = [
    { label: 'Constats critiques et élevés', color: '#e11d48', values: points.map((p) => p.metrics.findings.open.CRITICAL + p.metrics.findings.open.HIGH) },
    { label: 'Comptes sans méthode MFA', color: '#7c3aed', values: points.map((p) => p.metrics.mfa.notRegistered) },
  ];
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => pad + (i * (W - 2 * pad)) / (points.length - 1);
  const y = (v: number) => H - pad - (v / max) * (H - 2 * pad);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Évolution du ${points[0].day} au ${points.at(-1)?.day}`}>
        <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} className="stroke-slate-200 dark:stroke-slate-700" />
        <text x={pad} y={14} className="fill-slate-500 text-[10px]">{max}</text>
        {series.map((s) => <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />)}
      </svg>
      <ul className="mt-1 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-400">{series.map((s) => <li key={s.label} className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ backgroundColor: s.color }} aria-hidden />{s.label} : {s.values.at(-1)}</li>)}</ul>
    </div>
  );
}

export default function SentinelOverviewPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('sentinel.connections.manage');
  const [polling, setPolling] = useState(false);
  const query = useQuery<Overview>({
    queryKey: ['sentinel', 'overview'],
    queryFn: async () => {
      const data = await apiFetch<Overview>('/sentinel/overview');
      setPolling(data.connections.some((c) => c.syncStatus === 'QUEUED' || c.syncStatus === 'RUNNING'));
      return data;
    },
    refetchInterval: polling ? 4000 : false,
  });
  const history = useQuery<{ points: Array<{ day: string; metrics: Metrics }> }>({ queryKey: ['sentinel', 'history'], queryFn: () => apiFetch('/sentinel/history?days=90'), enabled: Boolean(query.data?.metrics) });
  const header = <PageHeader title="Humely Sentinel" description="La posture de sécurité de vos identités Microsoft 365 et Active Directory, en lecture seule : ce qui a été vérifié, ce qui ne peut pas l’être, et quoi faire en premier." />;

  if (query.isLoading) return <div className="space-y-5">{header}<Loading /></div>;
  if (query.isError || !query.data) return <div className="space-y-5">{header}<LoadError error={query.error} onRetry={() => void query.refetch()} /></div>;
  const { metrics: m, connections, limitedControls, topRecommendations, definitions, computedAt, adUncoveredAreas } = query.data;
  if (connections.length === 0) return <div className="space-y-5">{header}<ConnectFirst canManage={canManage} /></div>;

  const posture = POSTURE_META[m?.posture ?? 'NO_DATA'];
  const Icon = posture.icon;
  const failing = connections.filter((c) => c.lastRunStatus === 'FAILED');
  const hasEntra = connections.some((c) => c.kind === 'ENTRA');
  const hasAd = connections.some((c) => c.kind === 'AD');

  return (
    <div className="space-y-5">
      {header}
      <section aria-label="État général" className={`flex items-start gap-3 rounded-2xl border p-4 ${posture.tone}`}>
        <Icon size={22} aria-hidden className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-base font-bold">{posture.title}</p>
          <p className="text-sm">{posture.text}</p>
          {computedAt && <p className="mt-1 text-xs opacity-80">Analyse du {dateTime(computedAt)}</p>}
        </div>
      </section>

      {m?.scopeLimits?.includes('AD_PARTIAL_SCOPE') && (adUncoveredAreas?.length ?? 0) > 0 && (
        <section aria-labelledby="sentinel-ad-scope" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <h2 id="sentinel-ad-scope" className="font-semibold">Périmètre Active Directory partiel</h2>
          <p className="mt-1">Sentinel vérifie les comptes et les groupes sensibles de vos domaines. Il ne regarde pas encore :</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{adUncoveredAreas.map((area) => <li key={area}>{area}</li>)}</ul>
          <p className="mt-1">Aucun constat sur ces sujets ne veut donc pas dire qu’ils sont sûrs : pour eux, un audit dédié reste nécessaire.</p>
        </section>
      )}

      {failing.length > 0 && (
        <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          La dernière collecte a échoué pour {failing.map((c) => c.label).join(', ')} : les chiffres concernés ne sont pas à jour. {errorMessage(failing[0].lastErrorCode)} <Link href="/sentinel/connections" className="font-semibold underline">Voir les connexions</Link>
        </p>
      )}

      <section aria-labelledby="sentinel-environments" className="grid gap-3 md:grid-cols-2">
        <h3 id="sentinel-environments" className="sr-only">Environnements</h3>
        {connections.map((c) => {
          const health = connectionHealth(c);
          const gaps = Object.entries(c.coverage ?? {}).filter(([, v]) => v.status !== 'COMPLETE');
          const Kind = c.kind === 'ENTRA' ? Cloud : Server;
          return (
            <Link key={c.id} href="/sentinel/connections" className={`${cardClass} block p-4 hover:border-violet-300 dark:hover:border-violet-500/50`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Kind size={16} aria-hidden className="shrink-0" /><span className="truncate">{c.label}</span></span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${toneChip(health.tone)}`}>{(c.syncStatus === 'RUNNING' || c.syncStatus === 'QUEUED') && <RefreshCw size={11} aria-hidden className="animate-spin motion-reduce:animate-none" />}{health.label}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Dernière collecte réussie : {dateTime(c.lastSuccessAt)}</p>
              {gaps.length > 0 && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">Non disponible : {gaps.slice(0, 4).map(([key]) => DATASET_LABEL[key] ?? key).join(', ')}{gaps.length > 4 ? '…' : ''}</p>}
            </Link>
          );
        })}
      </section>

      {m && (
        <>
          <section aria-label="Constats ouverts" className={`${cardClass} p-5`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Constats ouverts</h3><Link href="/sentinel/findings" className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Tous les constats</Link></div>
            <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-5">
              {SEVERITIES.map((s) => <Stat key={s} label={SEVERITY_META[s].label} value={m.findings.open[s]} href={`/sentinel/findings?severity=${s}`} />)}
            </div>
            {(m.findings.excepted ?? 0) > 0 && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{m.findings.excepted} constat{(m.findings.excepted ?? 0) > 1 ? 's' : ''} sous exception documentée, non compté{(m.findings.excepted ?? 0) > 1 ? 's' : ''} ci-dessus : chaque exception a une justification et une date de fin, visibles sur le constat.</p>}
            {m.findings.notVerifiable > 0 && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400"><Link href="/sentinel/findings?state=NOT_VERIFIABLE" className="font-semibold underline">{m.findings.notVerifiable} constat{m.findings.notVerifiable > 1 ? 's' : ''} devenu{m.findings.notVerifiable > 1 ? 's' : ''} non vérifiable{m.findings.notVerifiable > 1 ? 's' : ''}</Link> : ni confirmés, ni résolus.</p>}
          </section>

          <div className="grid gap-4 lg:grid-cols-3">
            <section aria-labelledby="sentinel-mfa-card" className={`${cardClass} p-5`}>
              <h3 id="sentinel-mfa-card" className="text-base font-semibold text-slate-900 dark:text-slate-100">Couverture MFA vérifiable</h3>
              {!hasEntra ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Aucune source cloud connectée. Active Directory ne permet pas de vérifier la MFA.</p> : (
                <>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{rateLabel(m.mfa.rate)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{m.mfa.rate === null ? 'Aucun compte évaluable : le rapport Microsoft n’est pas lisible.' : `Méthode enregistrée, sur ${m.mfa.evaluable} comptes évaluables.`}</p>
                  <ul className="mt-3 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                    <li>{m.mfa.population} comptes actifs concernés</li>
                    <li><Link href="/sentinel/identities" className="hover:underline">{m.mfa.notRegistered} sans méthode enregistrée</Link></li>
                    <li>{m.mfa.unknown} dont l’état est inconnu{m.mfa.rateIsPartial ? ' (exclus du taux)' : ''}</li>
                  </ul>
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-400"><span className="font-semibold">Exigence par politique :</span> {m.mfa.policy.map((p) => POLICY_LABEL[p.state]).join(' ; ') || 'Non vérifiable'}. Enregistrer une méthode n’est pas l’exiger, et une politique ne prouve pas la couverture de chaque compte.</p>
                </>
              )}
              {hasAd && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400"><span className="font-semibold">{m.mfa.localNotVerifiable} comptes AD non vérifiables :</span> la MFA y dépend de vos VPN, RADIUS ou fournisseurs d’identité.</p>}
              <Definition definition={definitions.mfaCoverage} />
            </section>

            <section aria-labelledby="sentinel-priv-card" className={`${cardClass} p-5`}>
              <h3 id="sentinel-priv-card" className="text-base font-semibold text-slate-900 dark:text-slate-100">Comptes privilégiés</h3>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <Stat label="Identifiés" value={m.privileged.identified} sub={`${m.privileged.cloud} cloud, ${m.privileged.local} local`} href="/sentinel/privileged" />
                <Stat label="À risque" value={m.privileged.atRisk} href="/sentinel/findings?category=PRIVILEGE" />
                <Stat label="Évaluables (MFA)" value={m.privileged.evaluable} />
                <Stat label="Insuffisamment vérifiables" value={m.privileged.insufficientlyVerifiable} />
              </div>
              <Definition definition={definitions.privilegedAtRisk} />
            </section>

            <section aria-labelledby="sentinel-hygiene-card" className={`${cardClass} p-5`}>
              <h3 id="sentinel-hygiene-card" className="text-base font-semibold text-slate-900 dark:text-slate-100">Hygiène des identités</h3>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <Stat label={`Inactifs (> ${m.thresholds.inactivityDays} j)`} value={m.hygiene.inactive} href="/sentinel/findings?category=HYGIENE" />
                <Stat label="Désactivés, encore privilégiés" value={m.hygiene.disabledInSensitiveGroups} href="/sentinel/findings?category=PRIVILEGE" />
                <Stat label="Comptes de service à examiner" value={m.hygiene.serviceAccountsToReview} />
                <Stat label="Incohérences hybrides" value={m.hygiene.hybridInconsistencies} href="/sentinel/correlations" />
              </div>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{m.coverage.cloudIdentities} comptes cloud et {m.coverage.localIdentities} comptes locaux couverts, {m.coverage.hybridConfirmed} corrélation{m.coverage.hybridConfirmed > 1 ? 's' : ''} confirmée{m.coverage.hybridConfirmed > 1 ? 's' : ''}.</p>
              <Definition definition={definitions.inactive} />
            </section>
          </div>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="sentinel-top-recs" className={`${cardClass} p-5`}>
          <div className="flex items-baseline justify-between gap-2"><h3 id="sentinel-top-recs" className="text-base font-semibold text-slate-900 dark:text-slate-100">À faire en priorité</h3><Link href="/sentinel/recommendations" className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Toutes</Link></div>
          {topRecommendations.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Aucune recommandation ouverte d’après les contrôles exécutés.</p> : (
            <ol className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {topRecommendations.map((r) => <li key={r.key} className="py-2.5"><Link href="/sentinel/recommendations" className="group flex items-start gap-2"><span className="min-w-0 grow"><span className="block text-sm font-medium text-slate-900 group-hover:underline dark:text-slate-100">{r.title}</span><span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><SeverityChip severity={r.maxSeverity} />{r.affected} concerné{r.affected > 1 ? 's' : ''} · {RECOMMENDATION_STATUS_LABEL[r.status]}</span></span><ChevronRight size={15} aria-hidden className="mt-0.5 shrink-0 text-slate-400" /></Link></li>)}
            </ol>
          )}
        </section>

        <section aria-labelledby="sentinel-limits" className={`${cardClass} p-5`}>
          <h3 id="sentinel-limits" className="text-base font-semibold text-slate-900 dark:text-slate-100">Ce qui n’a pas pu être vérifié</h3>
          {limitedControls.length === 0 ? <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Tous les contrôles applicables ont pu conclure sur les données collectées.</p> : (
            <>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{limitedControls.length} contrôle{limitedControls.length > 1 ? 's' : ''} sans conclusion. Ce n’est ni un risque confirmé, ni une preuve de sécurité.</p>
              <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {limitedControls.map((c) => <li key={`${c.ruleId}-${c.scopeKey}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-slate-700 dark:text-slate-300"><span className="min-w-0">{c.name}</span><ControlChip status={c.status} /></li>)}
              </ul>
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="sentinel-trend" className={`${cardClass} p-5`}>
        <h3 id="sentinel-trend" className="text-base font-semibold text-slate-900 dark:text-slate-100">Évolution</h3>
        <div className="mt-2">{history.isLoading ? <Loading /> : history.data ? <TrendChart points={history.data.points} /> : <p className="text-sm text-slate-500 dark:text-slate-400">L’historique n’a pas pu se charger.</p>}</div>
      </section>
    </div>
  );
}
