"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download, FileText, Link2, Search, X } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CampaignPasswordStrengthCard } from '../../../../../components/password-health/CampaignPasswordStrengthCard';
import { CampaignLearningCard } from '../../../../../components/learning/LearningKpis';
import { apiFetch, getAccessToken, bearerHeaders } from '../../../../../lib/api';
import { pdfDownloadName } from '../../../../../lib/report-pdf';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { FunnelChart, type FunnelStep } from '../../../../../components/analytics/FunnelChart';
import { DonutChart } from '../../../../../components/analytics/DonutChart';
import { PasswordStrengthBadge } from '../../../../../components/password-health/PasswordStrengthBadge';
import { BehaviorBadge, type Behavior } from '../../../../../components/analytics/BehaviorBadge';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { ShareReportDialog, type ShareDuration, type ShareStatus } from '../../../../../components/campaigns/ShareReportDialog';

const BEHAVIOR_LABELS: Record<string, { label: string; color: string }> = {
  IGNORED: { label: 'Ignoré', color: '#3b82f6' },
  OPENED_ONLY: { label: 'Ouvert seulement', color: '#38bdf8' },
  CLICKED_OR_VISITED: { label: 'Cliqué', color: '#f59e0b' },
  SUBMITTED: { label: 'Identifiants compromis', color: '#f43f5e' },
  REPORTED: { label: 'Signalé', color: '#10b981' },
};

type Report = {
  campaign: {
    id: string;
    name: string;
    status: string;
    objective: string;
    startedAt: string | null;
    completedAt: string | null;
    observationDays?: number;
    scenario: { name: string; category: string } | null;
  };
  funnel: FunnelStep[];
  behaviorBreakdown: Record<string, number>;
  kpis: {
    targeted: number;
    sent: number;
    failed: number;
    openRate: number;
    openDetectedUnique: number;
    openInferredUnique: number;
    clickRate: number;
    submissionRate: number;
    reportRate: number;
    /** Reported only after clicking or submitting: in the report rate, not counted as a detection. */
    reportedAfterFailureUnique?: number;
    awarenessScore: number;
    scoreExplanation: string;
  };
  /** People whose interactions were kept out of every figure: link scanners, or after the observation window. */
  excludedInteractions?: { automated: number; late: number; afterReveal?: number };
  narrative: string[];
  insights: string[];
  /** Below the confidentiality threshold for a reader limited to some groups: no figure is returned (api/src/reports). */
  privacy?: { suppressed: boolean; minGroupSize: number | null };
  /** The reader's groups when their access is limited to some: every figure covers those people only. */
  restrictedToGroups?: string[] | null;
};

type RecipientRow = {
  recipientId: string;
  name: string;
  email: string;
  status: string;
  opened: boolean;
  clicked: boolean;
  visited: boolean;
  submitted: boolean;
  reported: boolean;
  score: number;
  badge: Behavior;
  passwordStrength?: string | null;
  lastInteractionAt: string | null;
};

type TimelineEvent = { eventType: string; occurredAt: string };

const EVENT_LABELS: Record<string, string> = {
  QUEUED: 'Mis en file d’envoi', SENT: 'E-mail envoyé', FAILED: 'Échec d’envoi', OPENED: 'E-mail ouvert',
  CLICKED: 'Lien cliqué', VISITED: 'Page de simulation visitée', FORM_SUBMITTED: 'Identifiants saisis (compromis)', REPORTED: 'E-mail signalé',
};

const pct = (v: number) => `${Math.round(v * 100)}%`;

async function downloadCsv(campaignId: string, campaignName: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/campaigns/${campaignId}/report/export.csv`, { headers: bearerHeaders(token) });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${campaignName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-rapport.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function downloadPdf(campaignId: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/campaigns/${campaignId}/report/export.pdf`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error('Le rapport PDF n’a pas pu être généré.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = pdfDownloadName(res, 'rapport-campagne.pdf');
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function CampaignReportPage() {
  const params = useParams<{ campaignId: string }>();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canExport = hasPermission('reports.export');
  // Same rule as the API: the per-person list and its nominative CSV need reports.individual.view (the CSV also needs reports.export).
  const canSeeIndividual = hasPermission('reports.individual.view');
  const canExportCsv = canExport && canSeeIndividual;
  const pdfMutation = useMutation({
    mutationFn: () => downloadPdf(params.campaignId),
    onSuccess: () => toast.success('Rapport PDF téléchargé.'),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Génération du PDF impossible'),
  });
  const [search, setSearch] = useState('');
  const [badgeFilter, setBadgeFilter] = useState('');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const [timelineFor, setTimelineFor] = useState<RecipientRow | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null);

  const { data: shareStatus } = useQuery<ShareStatus>({
    queryKey: ['campaign-report-share', params.campaignId],
    queryFn: () => apiFetch(`/campaigns/${params.campaignId}/report/share`),
    enabled: canExport,
  });
  const shareMutation = useMutation({
    mutationFn: (expiresInDays: ShareDuration) => apiFetch<{ url: string; createdAt: string; expiresAt: string }>(`/campaigns/${params.campaignId}/report/share`, { method: 'POST', body: JSON.stringify({ expiresInDays }) }),
    onSuccess: (result) => {
      setCreatedShareUrl(result.url);
      queryClient.setQueryData<ShareStatus>(['campaign-report-share', params.campaignId], { enabled: true, expired: false, createdAt: result.createdAt, expiresAt: result.expiresAt });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création du lien impossible'),
  });
  const revokeShareMutation = useMutation({
    mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/report/share`, { method: 'DELETE' }),
    onSuccess: () => {
      setCreatedShareUrl(null);
      queryClient.setQueryData<ShareStatus>(['campaign-report-share', params.campaignId], { enabled: false, expired: false, createdAt: null, expiresAt: null });
      toast.success('Lien de partage désactivé.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Désactivation impossible'),
  });

  const { data: report, isLoading } = useQuery<Report>({
    queryKey: ['campaign-report', params.campaignId],
    queryFn: () => apiFetch<Report>(`/campaigns/${params.campaignId}/report`),
  });

  const { data: recipients } = useQuery<{ items: RecipientRow[]; total: number; page: number; pageSize: number }>({
    queryKey: ['campaign-report-recipients', params.campaignId, search, badgeFilter, sort, page],
    queryFn: () => apiFetch(`/campaigns/${params.campaignId}/report/recipients?search=${encodeURIComponent(search)}&badge=${badgeFilter}&sort=${sort}&page=${page}&pageSize=20`),
    placeholderData: (prev) => prev,
    enabled: canSeeIndividual,
  });

  const showStrength = Boolean(recipients?.items.some((r) => r.passwordStrength));

  const { data: timeline } = useQuery<TimelineEvent[]>({
    queryKey: ['recipient-timeline', params.campaignId, timelineFor?.recipientId],
    queryFn: () => apiFetch(`/campaigns/${params.campaignId}/report/recipients/${timelineFor!.recipientId}/timeline`),
    enabled: !!timelineFor,
  });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement du rapport…</div>;
  if (!report) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Rapport introuvable.</div>;

  const hasSent = report.kpis.sent > 0;
  const suppressed = Boolean(report.privacy?.suppressed);
  const excluded = (report.excludedInteractions?.automated ?? 0) + (report.excludedInteractions?.late ?? 0) + (report.excludedInteractions?.afterReveal ?? 0);
  const restricted = Boolean(report.restrictedToGroups);

  return (
    <div className="space-y-6">
      <Link href={`/campaigns/${params.campaignId}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à la campagne</Link>

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{report.campaign.name}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {report.campaign.status} · {report.kpis.targeted} destinataires
              {report.campaign.scenario && <> · Scénario : {report.campaign.scenario.name} ({report.campaign.scenario.category})</>}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {canExportCsv && <button onClick={() => downloadCsv(report.campaign.id, report.campaign.name)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><Download size={13} />Exporter en CSV</button>}
            {canExport && !restricted && (
              <button onClick={() => setShareOpen(true)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">
                <Link2 size={13} />
                {shareStatus?.enabled ? 'Lien de partage actif' : 'Partager le rapport'}
              </button>
            )}
            {canExport && (
              <button
                onClick={() => pdfMutation.mutate()}
                disabled={pdfMutation.isPending}
                className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileText size={13} />
                {pdfMutation.isPending ? 'Génération…' : 'Télécharger le rapport PDF'}
              </button>
            )}
            {!suppressed && (
              <div className="group relative flex flex-col items-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 px-5 py-3 text-white">
                <span className="text-[10px] font-bold uppercase tracking-wide text-violet-100">Score de sensibilisation</span>
                <span className="text-2xl font-bold">{report.kpis.awarenessScore}/100</span>
                <div className="pointer-events-none absolute right-0 top-full z-10 mt-2 hidden w-64 rounded-xl bg-slate-900 p-3 text-[11px] leading-4 text-slate-200 dark:text-slate-700 group-hover:block">{report.kpis.scoreExplanation}</div>
              </div>
            )}
          </div>
        </div>
        {restricted && <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">Résultats limités à vos groupes : {report.restrictedToGroups!.join(', ') || 'aucun groupe'}. Les autres destinataires de la campagne ne sont pas comptés.</p>}
      </div>

      {suppressed ? (
        <EmptyState title="Résultats masqués" description={`Moins de ${report.privacy?.minGroupSize ?? 5} personnes de vos groupes ont reçu cette campagne : ses chiffres reviendraient presque à montrer des résultats individuels.`} />
      ) : !hasSent ? (
        <EmptyState title="Aucune donnée disponible" description="Cette campagne n'a pas encore été lancée, ou aucun e-mail n'a encore été envoyé." />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Taux de clic', pct(report.kpis.clickRate), null],
              ['Identifiants compromis', pct(report.kpis.submissionRate), null],
              ['Taux de signalement', pct(report.kpis.reportRate), report.kpis.reportedAfterFailureUnique ? `dont ${report.kpis.reportedAfterFailureUnique} après avoir cliqué : bon réflexe, mais pas compté comme une détection` : null],
            ].map(([label, value, note]) => (
              <div key={label} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-2xl font-bold text-slate-950 dark:text-slate-100">{value}</p>
                <p className="mt-1 text-xs font-medium text-slate-400 dark:text-slate-500">{label}</p>
                {note && <p className="mt-1 text-[10px] leading-4 text-slate-400 dark:text-slate-500">{note}</p>}
              </div>
            ))}
          </div>

          <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
            Ouvertures (indicatif) : {pct(report.kpis.openRate)}, dont {report.kpis.openDetectedUnique} détectée(s) et {report.kpis.openInferredUnique} déduite(s) d’un clic. Chiffre peu fiable : certaines messageries préchargent les images sans que personne n’ait lu le message, d’autres bloquent le pixel de suivi. À ne pas utiliser pour juger une campagne.
          </p>
          {excluded > 0 && (
            <p role="note" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">Interactions non comptées :</strong>{' '}
              {[
                report.excludedInteractions!.automated > 0 && `${report.excludedInteractions!.automated} personne${report.excludedInteractions!.automated > 1 ? 's' : ''} dont le lien a été ouvert par un robot de sécurité de messagerie (clic trop rapide ou outil automatique)`,
                report.excludedInteractions!.late > 0 && `${report.excludedInteractions!.late} personne${report.excludedInteractions!.late > 1 ? 's' : ''} ayant réagi après la période d’observation de ${report.campaign.observationDays ?? 7} jour${(report.campaign.observationDays ?? 7) > 1 ? 's' : ''}`,
                (report.excludedInteractions!.afterReveal ?? 0) > 0 && `${report.excludedInteractions!.afterReveal} personne${report.excludedInteractions!.afterReveal! > 1 ? 's' : ''} ayant signalé le message après avoir commencé la page pédagogique, donc en sachant qu’il s’agissait d’une simulation`,
              ].filter(Boolean).join(' ; ')}. Ces interactions n’entrent dans aucun taux ni score. Pour limiter les clics de robots, autorisez les domaines de simulation dans votre passerelle de messagerie.
            </p>
          )}

          {/* Both cover every recipient of the campaign: not shown to a reader limited to some groups. */}
          {!restricted && <CampaignLearningCard campaignId={params.campaignId} />}
          {!restricted && <CampaignPasswordStrengthCard campaignId={params.campaignId} />}

          <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Parcours des destinataires</h3>
              <div className="mt-5"><FunnelChart steps={report.funnel} /></div>
            </section>
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Répartition des comportements</h3>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Chaque destinataire compte une seule fois</p>
              <div className="mt-5 flex justify-center">
                {(() => {
                  const total = Object.values(report.behaviorBreakdown).reduce((a, b) => a + b, 0);
                  if (total === 0) return <p className="py-8 text-sm text-slate-400 dark:text-slate-500">Pas de données.</p>;
                  const slices = Object.entries(report.behaviorBreakdown)
                    .filter(([, v]) => v > 0)
                    .map(([key, value]) => ({ key, value, label: BEHAVIOR_LABELS[key]?.label ?? key, color: BEHAVIOR_LABELS[key]?.color ?? '#94a3b8' }));
                  return <DonutChart slices={slices} />;
                })()}
              </div>
            </section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Analyse comportementale</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">{report.narrative.map((line) => <li key={line}>{line}</li>)}</ul>
            </section>
            <section className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-6">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Points d&apos;attention</h3>
              {report.insights.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Rien à signaler de particulier pour cette campagne.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-amber-900">{report.insights.map((line) => <li key={line}>• {line}</li>)}</ul>
              )}
            </section>
          </div>

          {canSeeIndividual ? (
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-6 py-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Résultats individuels</h3>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Rechercher…" className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 pl-7 pr-2 text-xs" />
                </div>
                <select value={badgeFilter} onChange={(e) => { setBadgeFilter(e.target.value); setPage(1); }} className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-xs">
                  <option value="">Tous les comportements</option>
                  <option value="SAFE">Sûr</option>
                  <option value="INTERMEDIATE">Intermédiaire</option>
                  <option value="AT_RISK">À sensibiliser</option>
                </select>
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-xs">
                  <option value="name">Trier par nom</option>
                  <option value="score">Trier par score</option>
                  <option value="lastInteraction">Trier par dernière interaction</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-sm">
                <thead><tr className="bg-slate-50/60 dark:bg-slate-800">
                  <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Employé</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Ouvert (indicatif)</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Cliqué</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Page visitée</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Identifiants</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Signalé</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Comportement</th>
                  {showStrength && <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Robustesse du mot de passe</th>}
                </tr></thead>
                <tbody>
                  {recipients?.items.map((r) => (
                    <tr key={r.recipientId} className="cursor-pointer border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50/60 dark:hover:bg-slate-800" onClick={() => setTimelineFor(r)}>
                      <td className="px-6 py-3"><p className="font-medium text-slate-800 dark:text-slate-200">{r.name}</p><p className="text-xs text-slate-400 dark:text-slate-500">{r.email}</p></td>
                      <td className="px-4 py-3">{r.opened ? '✓' : '—'}</td>
                      <td className="px-4 py-3">{r.clicked ? '✓' : '—'}</td>
                      <td className="px-4 py-3">{r.visited ? '✓' : '—'}</td>
                      <td className="px-4 py-3">{r.submitted ? 'Compromis' : '—'}</td>
                      <td className="px-4 py-3">{r.reported ? '✓' : '—'}</td>
                      <td className="px-4 py-3"><BehaviorBadge behavior={r.badge} /></td>
                      {showStrength && <td className="px-4 py-3"><PasswordStrengthBadge level={r.passwordStrength} /></td>}
                    </tr>
                  ))}
                  {recipients && recipients.items.length === 0 && <tr><td colSpan={showStrength ? 8 : 7} className="px-6 py-10 text-center text-slate-400 dark:text-slate-500">Aucun résultat pour ces filtres.</td></tr>}
                </tbody>
              </table>
            </div>
            {recipients && recipients.total > recipients.pageSize && (
              <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-6 py-3 text-xs text-slate-500 dark:text-slate-400">
                <span>{recipients.total} destinataires</span>
                <div className="flex gap-2">
                  <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 font-semibold disabled:opacity-40">Précédent</button>
                  <button disabled={page * recipients.pageSize >= recipients.total} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1 font-semibold disabled:opacity-40">Suivant</button>
                </div>
              </div>
            )}
          </section>
          ) : (
            <section className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Les résultats individuels (nom, comportement de chaque destinataire) demandent le droit « Voir les données individuelles ». Les chiffres ci-dessus restent agrégés.
            </section>
          )}
        </>
      )}

      {timelineFor && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={() => setTimelineFor(null)}>
          <div className="max-h-[80vh] w-full max-w-md overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div><h3 className="font-bold text-slate-900 dark:text-slate-100">{timelineFor.name}</h3><p className="text-xs text-slate-400 dark:text-slate-500">{timelineFor.email}</p></div>
              <button onClick={() => setTimelineFor(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"><X size={16} /></button>
            </div>
            {!timeline ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
            ) : timeline.length === 0 ? (
              <p className="text-sm text-slate-400 dark:text-slate-500">Aucune interaction enregistrée pour ce destinataire.</p>
            ) : (
              <ol className="space-y-3 border-l border-slate-200 dark:border-slate-800 pl-4">
                {timeline.map((event, i) => (
                  <li key={i} className="relative text-sm">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-violet-500" />
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{EVENT_LABELS[event.eventType] ?? event.eventType}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{new Date(event.occurredAt).toLocaleString('fr-FR')}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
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
