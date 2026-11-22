"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CampaignPasswordStrengthCard } from '../../../../../components/password-health/CampaignPasswordStrengthCard';
import { CampaignLearningCard } from '../../../../../components/learning/LearningKpis';
import { apiFetch, getAccessToken, bearerHeaders, HttpError } from '../../../../../lib/api';
import { pdfDownloadName } from '../../../../../lib/report-pdf';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { canAccessPath } from '../../../../../lib/route-access';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { ShareReportDialog, type ShareDuration, type ShareStatus } from '../../../../../components/campaigns/ShareReportDialog';
import { DetailPanels } from '../../../../../components/campaign-report/DetailPanels';
import { GroupGaps } from '../../../../../components/campaign-report/GroupGaps';
import { KeyIndicators } from '../../../../../components/campaign-report/KeyIndicators';
import { Lessons } from '../../../../../components/campaign-report/Lessons';
import { CARD, Skeleton } from '../../../../../components/campaign-report/parts';
import { ReactionBreakdown } from '../../../../../components/campaign-report/ReactionBreakdown';
import { RecipientsSection } from '../../../../../components/campaign-report/RecipientsSection';
import { ReportHeader } from '../../../../../components/campaign-report/ReportHeader';
import { ReportNav, type NavItem } from '../../../../../components/campaign-report/ReportNav';
import { ReportSkeleton } from '../../../../../components/campaign-report/ReportSkeleton';
import { buildIndicators, positiveFacts, type AnalysisPayload, type CampaignReport } from '../../../../../components/campaign-report/report-model';
import { VerdictHero, type AnalysisState } from '../../../../../components/campaign-report/VerdictHero';
import { useT } from '../../../../../lib/i18n';

async function downloadFile(path: string, fallbackName: string, nameFrom: (res: Response) => string, failure: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}${path}`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error(failure);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nameFrom(res) || fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function CampaignReportPage() {
  const params = useParams<{ campaignId: string }>();
  const campaignId = params.campaignId;
  const { hasPermission, user } = useAuth();
  const toast = useToast();
  const t = useT();
  const queryClient = useQueryClient();
  const canExport = hasPermission('reports.export');
  // Same rule as the API: the per-person list and its nominative CSV need reports.individual.view (the CSV also needs reports.export).
  const canSeeIndividual = hasPermission('reports.individual.view');
  const canExportCsv = canExport && canSeeIndividual;

  const [shareOpen, setShareOpen] = useState(false);
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null);
  // "Voir les personnes concernées" opens the list already filtered: the key remounts it with the new starting filter.
  const [people, setPeople] = useState<{ badge: '' | 'AT_RISK'; key: number }>({ badge: '', key: 0 });

  const pdfMutation = useMutation({
    mutationFn: () => downloadFile(`/campaigns/${campaignId}/report/export.pdf`, 'rapport-campagne.pdf', (res) => pdfDownloadName(res, 'rapport-campagne.pdf'), t('Le rapport PDF n’a pas pu être généré.')),
    onSuccess: () => toast.success(t('Rapport PDF téléchargé.')),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Génération du PDF impossible')),
  });

  const { data: shareStatus } = useQuery<ShareStatus>({
    queryKey: ['campaign-report-share', campaignId],
    queryFn: () => apiFetch(`/campaigns/${campaignId}/report/share`),
    enabled: canExport,
  });
  const shareMutation = useMutation({
    mutationFn: (expiresInDays: ShareDuration) => apiFetch<{ url: string; createdAt: string; expiresAt: string }>(`/campaigns/${campaignId}/report/share`, { method: 'POST', body: JSON.stringify({ expiresInDays }) }),
    onSuccess: (result) => {
      setCreatedShareUrl(result.url);
      queryClient.setQueryData<ShareStatus>(['campaign-report-share', campaignId], { enabled: true, expired: false, createdAt: result.createdAt, expiresAt: result.expiresAt });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Création du lien impossible')),
  });
  const revokeShareMutation = useMutation({
    mutationFn: () => apiFetch(`/campaigns/${campaignId}/report/share`, { method: 'DELETE' }),
    onSuccess: () => {
      setCreatedShareUrl(null);
      queryClient.setQueryData<ShareStatus>(['campaign-report-share', campaignId], { enabled: false, expired: false, createdAt: null, expiresAt: null });
      toast.success(t('Lien de partage désactivé.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Désactivation impossible')),
  });

  const reportQuery = useQuery<CampaignReport>({
    queryKey: ['campaign-report', campaignId],
    queryFn: () => apiFetch<CampaignReport>(`/campaigns/${campaignId}/report`),
    // A missing or forbidden report will not appear by asking again: say so at once instead of leaving the skeleton up through the retries.
    retry: (count, cause) => !(cause instanceof HttpError && cause.status >= 400 && cause.status < 500) && count < 2,
  });
  const report = reportQuery.data;
  const suppressed = Boolean(report?.privacy?.suppressed);
  const hasSent = (report?.kpis.sent ?? 0) > 0;
  const restricted = Boolean(report?.restrictedToGroups);

  // Conclusions, per-group rates and cutoffs: the rules engine the PDF uses. The figures above do not wait for it.
  const analysisQuery = useQuery<AnalysisPayload>({
    queryKey: ['campaign-report-analysis', campaignId],
    queryFn: () => apiFetch<AnalysisPayload>(`/campaigns/${campaignId}/report/analysis`),
    enabled: Boolean(report) && !suppressed && hasSent,
    retry: false,
  });
  const payload = analysisQuery.data;

  const openPdf = () => pdfMutation.mutate();
  const openCsv = () => {
    if (!report) return;
    const name = `${report.campaign.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-rapport.csv`;
    downloadFile(`/campaigns/${campaignId}/report/export.csv`, name, () => name, t('L’export CSV n’a pas pu être généré.')).catch((cause) => toast.error(cause instanceof Error ? cause.message : t('Export impossible')));
  };

  if (reportQuery.isLoading) return <ReportSkeleton />;
  if (reportQuery.isError || !report) {
    return (
      <div role="alert" className={`${CARD} mx-auto max-w-xl p-8 text-center`}>
        <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('Rapport introuvable.')}</p>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{reportQuery.error instanceof Error ? reportQuery.error.message : t('Le rapport n’a pas pu être chargé.')}</p>
        <button type="button" onClick={() => reportQuery.refetch()} className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><RefreshCw size={13} aria-hidden />{t('Réessayer')}</button>
      </div>
    );
  }

  const indicators = buildIndicators(report, payload?.thresholds ?? null, payload?.samplePolicy ?? null);
  const analysisState: AnalysisState = analysisQuery.isError
    ? { status: 'error', retry: () => analysisQuery.refetch() }
    : payload ? { status: 'ready', analysis: payload.analysis } : { status: 'loading' };
  const analysis = payload?.analysis ?? null;
  const partition = analysis?.reactions ?? null;
  const groups = payload?.groups ?? [];
  const facts = payload ? positiveFacts(report, partition, payload.samplePolicy) : [];
  const reportButtonHref = canAccessPath('/settings/report-button', hasPermission, Boolean(user?.isPlatformAdmin)) ? '/settings/report-button' : null;
  const provisional = report.campaign.status !== 'COMPLETED';

  const seePeople = () => {
    setPeople((p) => ({ badge: 'AT_RISK', key: p.key + 1 }));
    // The section is already on the page: scroll to it once the filter is in.
    requestAnimationFrame(() => document.getElementById('personnes')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
  };

  const nav: NavItem[] = [
    { id: 'synthese', label: t('Synthèse') },
    { id: 'indicateurs', label: t('Chiffres clés') },
    ...(partition ? [{ id: 'comportements', label: t('Comportements') }] : []),
    ...(analysis ? [{ id: 'enseignements', label: t('Enseignements') }] : []),
    ...(groups.length >= 2 ? [{ id: 'groupes', label: t('Groupes') }] : []),
    ...(payload ? [{ id: 'detail', label: t('Détail') }] : []),
    ...(canSeeIndividual ? [{ id: 'personnes', label: t('Personnes') }] : []),
  ];

  return (
    <div className="space-y-8">
      <ReportHeader
        report={report}
        campaignId={campaignId}
        canExportPdf={canExport}
        canExportCsv={canExportCsv}
        canShare={canExport && !restricted}
        shareActive={Boolean(shareStatus?.enabled)}
        pdfPending={pdfMutation.isPending}
        onPdf={openPdf}
        onCsv={openCsv}
        onShare={() => setShareOpen(true)}
      />

      {restricted && <p role="note" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('Résultats limités à vos groupes : {groups}. Les autres destinataires de la campagne ne sont pas comptés.', { groups: report.restrictedToGroups!.join(', ') || t('aucun groupe') })}</p>}

      {suppressed ? (
        <EmptyState title={t('Résultats masqués')} description={t('Moins de {count} personnes de vos groupes ont reçu cette campagne : ses chiffres reviendraient presque à montrer des résultats individuels.', { count: report.privacy?.minGroupSize ?? 5 })} />
      ) : !hasSent ? (
        <EmptyState title={t('Aucune donnée disponible')} description={t('Cette campagne n’a pas encore été lancée, ou aucun e-mail n’a encore été envoyé.')} action={<Link href={`/campaigns/${campaignId}`} className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">{t('Retour à la campagne')}</Link>} />
      ) : (
        <>
          {provisional && <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">{t('Cette campagne n’est pas terminée : les résultats peuvent encore évoluer pendant la période d’observation.')}</p>}

          <div className="space-y-8">
            <ReportNav items={nav} />
            <VerdictHero report={report} state={analysisState} indicators={indicators} thresholds={payload?.thresholds ?? null} policy={payload?.samplePolicy ?? null} facts={facts} />
            <KeyIndicators report={report} indicators={indicators} policy={payload?.samplePolicy ?? null} />

            {analysisState.status === 'loading' && (
              <div aria-hidden className={`${CARD} p-6`}><Skeleton className="h-9 w-full" /><div className="mt-5 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div></div>
            )}
            {partition && <ReactionBreakdown partition={partition} />}
            {analysis && payload && (
              <Lessons
                analysis={analysis}
                facts={facts}
                canSeePeople={canSeeIndividual}
                onSeePeople={seePeople}
                groupsHref={groups.length >= 2 ? '#groupes' : null}
                reportButtonHref={reportButtonHref}
              />
            )}

            {/* Both cover every recipient of the campaign: not shown to a reader limited to some groups. Each draws nothing when it has nothing to say. */}
            {!restricted && (
              <div className="space-y-4 empty:hidden">
                <CampaignLearningCard campaignId={campaignId} />
                <CampaignPasswordStrengthCard campaignId={campaignId} />
              </div>
            )}

            {payload && <GroupGaps groups={groups} campaignClickRate={report.kpis.clickRate} thresholds={payload.thresholds} policy={payload.samplePolicy} />}
            {payload && <DetailPanels report={report} indicators={indicators} thresholds={payload.thresholds} policy={payload.samplePolicy} submissionMeasurable={(report.submissionMeasurable ?? report.kpis.sent) > 0} />}

            {canSeeIndividual ? (
              <RecipientsSection key={people.key} campaignId={campaignId} initialBadge={people.badge} />
            ) : (
              <section className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                {t('Les résultats individuels (nom, comportement de chaque destinataire) demandent le droit « Voir les données individuelles ». Les chiffres ci-dessus restent agrégés.')}
              </section>
            )}
          </div>
        </>
      )}

      {shareOpen && (
        <ShareReportDialog
          status={shareStatus}
          createdUrl={createdShareUrl}
          pending={shareMutation.isPending || revokeShareMutation.isPending}
          onCreateOrRotate={(days) => shareMutation.mutate(days)}
          onRevoke={() => revokeShareMutation.mutate()}
          onClose={() => { setShareOpen(false); setCreatedShareUrl(null); }}
        />
      )}
    </div>
  );
}
