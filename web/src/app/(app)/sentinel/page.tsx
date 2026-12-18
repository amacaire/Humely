"use client";

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { BeforeData, HybridTopic, HygieneTopic, Limits, link, MfaTopic, PostureBand, PriorityList, PrivilegeTopic, TopicRow } from '../../../components/sentinel/overview-parts';
import { SentinelTrend } from '../../../components/sentinel/SentinelTrend';
import { LoadError, Loading, PageHeader } from '../../../components/sentinel/ui';
import { Notice } from '../../../components/automation-detail/parts';
import { SectionHead, surface } from '../../../components/training-report/report-parts';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { errorMessage, type Overview } from '../../../lib/sentinel';
import { limitGroups, topicView, type ControlRow, type Topic } from '../../../lib/sentinel-overview';

const DESCRIPTION = 'La sécurité des comptes de vos annuaires Microsoft 365 et Active Directory, lus sans rien modifier : ce qui est à corriger en premier, ce que les contrôles ont observé, et ce qu’ils n’ont pas pu vérifier.';

/**
 * Sentinel's overview. Read in order: the state (posture, findings by severity, controls that concluded, sources), what to fix first, each topic with the controls
 * behind it, the evolution, and what could not be verified. Every number is the stored analysis' (GET /sentinel/overview); the controls list (GET /sentinel/controls)
 * only adds which control each number comes from, so every line can open exactly its findings.
 */
export default function SentinelOverviewPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('sentinel.connections.manage');
  const [polling, setPolling] = useState(false);
  const [now] = useState(() => Date.now());
  const query = useQuery<Overview>({
    queryKey: ['sentinel', 'overview'],
    queryFn: async () => {
      const data = await apiFetch<Overview>('/sentinel/overview');
      setPolling(data.connections.some((c) => c.syncStatus === 'QUEUED' || c.syncStatus === 'RUNNING'));
      return data;
    },
    refetchInterval: polling ? 4000 : false,
  });
  const analysed = Boolean(query.data?.metrics) && Boolean(query.data?.connections.some((c) => c.lastSuccessAt));
  const controls = useQuery<ControlRow[]>({ queryKey: ['sentinel', 'controls', query.data?.computedAt ?? null], queryFn: () => apiFetch('/sentinel/controls'), enabled: analysed });
  const recommendationCount = useQuery<{ items: unknown[] }>({ queryKey: ['sentinel', 'recommendations'], queryFn: () => apiFetch('/sentinel/recommendations'), enabled: analysed && (query.data?.topRecommendations.length ?? 0) >= 5 });
  const header = <PageHeader title="Sentinel" description={DESCRIPTION} />;

  if (query.isLoading) return <div className="space-y-5">{header}<Loading /></div>;
  if (query.isError || !query.data) return <div className="space-y-5">{header}<LoadError error={query.error} onRetry={() => void query.refetch()} /></div>;
  const { metrics: m, connections, limitedControls, topRecommendations, definitions, computedAt, adUncoveredAreas } = query.data;
  if (!m || !analysed) return <div className="space-y-6">{header}<BeforeData connections={connections} canManage={canManage} now={now} /></div>;

  const hasEntra = connections.some((c) => c.kind === 'ENTRA');
  const hasAd = connections.some((c) => c.kind === 'AD');
  const failing = connections.filter((c) => c.lastRunStatus === 'FAILED');
  const stale = connections.filter((c) => c.stale && c.lastRunStatus !== 'FAILED');
  const scopeLabels = new Map(connections.map((c) => [c.id, c.label]));
  const rows = controls.data?.map((c) => ({ ...c, scopeLabel: c.scopeKey === 'HYBRID' ? 'Cloud et local' : scopeLabels.get(c.scopeKey) ?? c.scopeLabel }));
  const view = (topic: Topic) => (rows ? topicView(rows, topic) : null);
  const topicProps = (topic: Topic) => ({ view: view(topic), loading: controls.isLoading, failed: controls.isError, retry: () => void controls.refetch() });
  const undetermined = new Map((controls.data ?? []).map((c) => [`${c.ruleId}:${c.scopeKey}`, c.undetermined]));
  const groups = limitGroups(limitedControls, scopeLabels, controls.data ? undetermined : undefined);
  const collectionRisks = rows ? topicView(rows.map((r) => ({ ...r, category: r.category === 'COLLECTION' ? 'HYGIENE' : null })), 'HYGIENE').risks : [];
  const adUncovered = m.scopeLimits?.includes('AD_PARTIAL_SCOPE') ? adUncoveredAreas : [];
  const totalRecommendations = recommendationCount.data?.items.length ?? null;

  return (
    <div className="space-y-10">
      <div className="space-y-5">
        {header}
        {failing.length > 0 && (
          <Notice tone="danger" role="alert" title={`La dernière collecte a échoué pour ${failing.map((c) => c.label).join(', ')}`}>
            Les chiffres qui en dépendent ne sont pas à jour. {errorMessage(failing[0].lastErrorCode)} <Link href="/sentinel/connections" className="font-semibold underline">Voir les connexions</Link>
          </Notice>
        )}
        {stale.length > 0 && (
          <Notice tone="warning" title={`Données trop anciennes pour ${stale.map((c) => c.label).join(', ')}`}>
            Au-delà de {m.thresholds.staleAfterHours} heures sans collecte réussie, les contrôles de ces annuaires ne concluent plus. <Link href="/sentinel/connections" className="font-semibold underline">Voir les connexions</Link>
          </Notice>
        )}
        <PostureBand metrics={m} computedAt={computedAt} connections={connections} now={now} />
      </div>

      <section aria-labelledby="sentinel-priorities" className="space-y-4">
        <SectionHead id="sentinel-priorities" title="À corriger en premier" hint="Chaque recommandation regroupe des constats ouverts. Ouvrez-la pour lire les étapes de correction et suivre son avancement." />
        {topRecommendations.length === 0
          ? <p className={`${surface} px-5 py-6 text-sm leading-6 text-slate-700 sm:px-6 dark:text-slate-300`}>Aucune recommandation ouverte d’après les contrôles qui ont pu conclure.{groups.length > 0 && <> Certains n’ont pas pu conclure : <a href="#sentinel-limits" className={link}>voir ce qui n’a pas pu être vérifié</a>.</>}</p>
          : <PriorityList items={topRecommendations} total={totalRecommendations} />}
      </section>

      <section aria-labelledby="sentinel-topics" className="space-y-4">
        <SectionHead id="sentinel-topics" title="Par sujet" hint="L’indicateur à gauche, les contrôles qui l’alimentent à droite. Chaque ligne ouvre exactement les constats qu’elle compte." />
        <div className={`${surface} divide-y divide-slate-200 dark:divide-slate-800`}>
          <TopicRow id="topic-mfa" title="Double authentification (MFA)" {...topicProps('MFA')}><MfaTopic m={m} connections={connections} definition={definitions.mfaCoverage} /></TopicRow>
          <TopicRow id="topic-privilege" title="Comptes privilégiés" {...topicProps('PRIVILEGE')}><PrivilegeTopic m={m} definition={definitions.privilegedAtRisk} /></TopicRow>
          <TopicRow id="topic-hygiene" title="Hygiène des comptes" {...topicProps('HYGIENE')}><HygieneTopic m={m} definition={definitions.inactive} /></TopicRow>
          {hasEntra && hasAd && <TopicRow id="topic-hybrid" title="Cohérence entre cloud et local" {...topicProps('HYBRID')}><HybridTopic m={m} definition={definitions.hybrid} /></TopicRow>}
        </div>
      </section>

      <SentinelTrend hasEntra={hasEntra} />

      <section aria-labelledby="sentinel-limits" className="scroll-mt-6 space-y-4">
        <SectionHead id="sentinel-limits" title="Ce que Sentinel n’a pas pu vérifier" hint="Un contrôle sans conclusion n’est ni un risque confirmé, ni une preuve de sécurité. Les causes sont regroupées par ce qui permettrait de conclure." />
        {groups.length === 0 && collectionRisks.length === 0 && adUncovered.length === 0
          ? <p className={`${surface} px-5 py-6 text-sm leading-6 text-slate-700 sm:px-6 dark:text-slate-300`}>Tous les contrôles exécutés ont pu conclure sur les données collectées.</p>
          : <Limits groups={groups} collectionRisks={collectionRisks} adUncovered={adUncovered} />}
      </section>
    </div>
  );
}
