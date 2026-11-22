"use client";

import { PasswordStrengthBadge } from '../../../../components/password-health/PasswordStrengthBadge';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, BarChart3, Copy, Pause, Play, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isSmtpNotConfigured } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { tx, useT } from '../../../../lib/i18n';
import { useToast } from '../../../../lib/toast-context';
import { DeleteCampaignDialog } from '../../../../components/campaign-wizard/DeleteCampaignDialog';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { rate, STATUS_LABEL } from '../../../../components/campaigns/campaign-utils';

type Campaign = {
  id: string;
  name: string;
  objective: string;
  status: string;
  failureReason?: string | null;
  recipientCount: number;
  metrics?: Partial<Record<'sent' | 'delivered' | 'opened' | 'clicked' | 'submitted' | 'reported', number>>;
  metricsWithheld?: boolean;
};

// Shape of GET /campaigns/:id/report/recipients (the report endpoint itself no longer carries a recipient list).
type RecipientsPage = {
  items: Array<{ recipientId: string; name: string; email: string; status: string; submitted: boolean; reported: boolean; passwordStrength?: string | null }>;
  total: number;
};

const METRICS = [
  ['sent', tx('Envoyés')], ['delivered', tx('Délivrés')], ['opened', tx('Ouverts (indicatif)')], ['clicked', tx('Cliqués')], ['submitted', tx('Identifiants compromis')], ['reported', tx('Signalés')],
] as const;

const statusLabels: Record<string, string> = {
  PENDING: tx('En attente'), SENT: tx('Envoyé'), DELIVERED: tx('Délivré'), OPENED: tx('Ouvert'), CLICKED: tx('A cliqué'), REPORTED: tx('A signalé'), FAILED: tx('Échec'),
};

export default function CampaignDetailPage() {
  const t = useT();
  const params = useParams<{ campaignId: string }>();
  const { hasPermission } = useAuth();
  const canLaunch = hasPermission('campaigns.launch');
  const canEdit = hasPermission('campaigns.edit');
  const canDelete = hasPermission('campaigns.delete');
  const canCreate = hasPermission('campaigns.create');
  const router = useRouter();
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  // Launching sends real e-mails and cancelling cannot be undone: both are confirmed first, as on the campaigns list.
  const [confirming, setConfirming] = useState<'launch' | 'cancel' | null>(null);
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [smtpMissing, setSmtpMissing] = useState(false);

  const { data: campaign, isLoading } = useQuery<Campaign>({
    queryKey: ['campaign', params.campaignId],
    queryFn: () => apiFetch<Campaign>(`/campaigns/${params.campaignId}`),
    // While e-mails are leaving, the status and the counters move on their own: followed every few seconds, then no more.
    refetchInterval: (query) => (['QUEUED', 'RUNNING'].includes(query.state.data?.status ?? '') ? 4000 : false),
  });
  const { data: recipientsPage } = useQuery<RecipientsPage>({
    queryKey: ['campaign-recipients', params.campaignId],
    queryFn: () => apiFetch<RecipientsPage>(`/campaigns/${params.campaignId}/report/recipients?pageSize=100`),
    retry: false,
  });
  const recipients = recipientsPage?.items ?? [];
  // Shown only once somebody's level exists (identified mode).
  const showStrength = recipients.some((r) => r.passwordStrength);
  const RECIPIENT_GRID = showStrength ? 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1.1fr)]' : 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_minmax(0,1.3fr)]';

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['campaign', params.campaignId] });
    queryClient.invalidateQueries({ queryKey: ['campaigns'] });
  };
  const onError = (cause: unknown) => {
    setConfirming(null);
    setSmtpMissing(isSmtpNotConfigured(cause));
    setError(cause instanceof Error ? cause.message : t('Action impossible'));
  };
  const done = (message: string) => () => { setConfirming(null); setError(''); toast.success(message); invalidate(); };
  const launchMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/launch`, { method: 'POST' }), onSuccess: done(t('Campagne lancée : les e-mails partent.')), onError });
  const pauseMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/pause`, { method: 'POST' }), onSuccess: () => {
    done(t('Campagne mise en pause : les e-mails restants ne partiront qu’à la reprise.'))();
    // An e-mail already handed to the server at the moment of the pause still lands: its count is read again once it has.
    window.setTimeout(invalidate, 4000);
  }, onError });
  const resumeMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/resume`, { method: 'POST' }), onSuccess: done(t('Campagne reprise : les e-mails restants partent.')), onError });
  const deleteMutation = useMutation({
    mutationFn: () => apiFetch<{ name: string }>(`/campaigns/${params.campaignId}`, { method: 'DELETE' }),
    onSuccess: (result) => {
      queryClient.removeQueries({ queryKey: ['campaign', params.campaignId] });
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      toast.success(t('Campagne « {name} » supprimée.', { name: result.name }));
      router.push('/campaigns');
    },
    onError: (cause) => {
      setDeleting(false);
      onError(cause);
    },
  });
  const cancelMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/cancel`, { method: 'POST' }), onSuccess: done(t('Campagne annulée.')), onError });
  const duplicateMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string; name: string }>(`/campaigns/${params.campaignId}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      toast.success(t('Campagne « {name} » créée — même destinataires, prête à ajuster puis relancer.', { name: created.name }));
      router.push(`/campaigns/${created.id}`);
    },
    onError,
  });
  // One action at a time: a double click (or a second button) while a request is under way is ignored, never sent twice.
  const busy = launchMutation.isPending || pauseMutation.isPending || resumeMutation.isPending || cancelMutation.isPending || deleteMutation.isPending || duplicateMutation.isPending;

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">{t('Chargement…')}</div>;
  if (!campaign) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">{t('Campagne introuvable.')}</div>;

  return (
    <div className="space-y-6">
      <Link href="/campaigns" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />{t('Retour aux campagnes')}</Link>

      {campaign.status === 'FAILED' && (
        <div role="alert" className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div>
            <p className="font-semibold">{t('Campagne en erreur : aucun e-mail n’a été envoyé.')}</p>
            <p className="mt-1 text-rose-700">{campaign.failureReason ?? t('Vérifiez la configuration SMTP de votre organisation, puis créez une nouvelle campagne.')}</p>
          </div>
          <Link href="/settings/smtp" className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500">{t('Configurer le SMTP')}</Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{campaign.name}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('{count, plural, one {{count} destinataire} other {{count} destinataires}} · statut {status}', { count: campaign.recipientCount, status: campaign.status in STATUS_LABEL ? t(STATUS_LABEL[campaign.status as keyof typeof STATUS_LABEL]) : campaign.status })}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/campaigns/${params.campaignId}/report`} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"><BarChart3 size={13} />{t('Voir le rapport')}</Link>
          {canCreate && (
            <button type="button" onClick={() => duplicateMutation.mutate()} disabled={duplicateMutation.isPending} title={t('Créer une nouvelle campagne, même destinataires et contenu, pour relancer une variante')} className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"><Copy size={13} aria-hidden />{t('Dupliquer')}</button>
          )}
          {canLaunch && ['DRAFT', 'SCHEDULED'].includes(campaign.status) && <button type="button" onClick={() => setConfirming('launch')} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"><Play size={13} />{t('Lancer')}</button>}
          {canDelete && (
            <button type="button" onClick={() => setDeleting(true)} disabled={['RUNNING', 'QUEUED'].includes(campaign.status)} title={['RUNNING', 'QUEUED'].includes(campaign.status) ? t('Mettez la campagne en pause ou annulez-la avant de la supprimer.') : undefined} className="flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 outline-offset-2 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-400 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={13} aria-hidden />{t('Supprimer')}</button>
          )}
          {canEdit && (
            <>
              {['QUEUED', 'RUNNING'].includes(campaign.status) && <button type="button" onClick={() => pauseMutation.mutate()} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-orange-100 px-3 py-2 text-xs font-semibold text-orange-700 disabled:opacity-60"><Pause size={13} />{t('Pause')}</button>}
              {campaign.status === 'PAUSED' && <button type="button" onClick={() => resumeMutation.mutate()} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"><Play size={13} />{t('Reprendre')}</button>}
              {!['COMPLETED', 'CANCELLED'].includes(campaign.status) && <button type="button" onClick={() => setConfirming('cancel')} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 disabled:opacity-60"><X size={13} />{t('Annuler')}</button>}
            </>
          )}
        </div>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-rose-600">
          <p>{error}</p>
          {smtpMissing && <Link href="/settings/smtp" className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500">{t('Configurer le SMTP')}</Link>}
        </div>
      )}

      {campaign.status === 'PAUSED' && campaign.failureReason && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">{campaign.failureReason}</div>
      )}
      {campaign.metricsWithheld && (
        <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">{t('Trop peu de personnes de votre périmètre ont reçu cette campagne pour en afficher les chiffres.')}</p>
      )}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {METRICS.map(([key, label]) => {
          const value = campaign.metrics?.[key] ?? 0;
          // "sent" is the denominator every other rate is computed against — showing a rate for itself
          // would always read as 100%, which says nothing. Every other tile gets its share of "sent",
          // null (shown as nothing, not "0%") when nothing has been sent yet — same convention as the
          // campaigns list page's own clickRate/reportRate (campaign-utils.ts), reused here rather than
          // reimplemented, so the two pages can never silently compute "the same" rate two different ways.
          const pct = key === 'sent' || campaign.metricsWithheld ? null : rate(value, campaign.metrics?.sent ?? 0);
          return (
            <div key={key} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-950 dark:text-slate-100">{campaign.metricsWithheld ? '—' : value}</span>
                {pct !== null && <span className="text-sm font-semibold text-slate-400 dark:text-slate-500">({pct} %)</span>}
              </div>
              <div className="mt-1 text-xs text-slate-400 dark:text-slate-500">{t(label)}</div>
            </div>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-6 py-4"><h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Destinataires')}</h3>{recipientsPage && recipientsPage.total > recipients.length && <Link href={`/campaigns/${params.campaignId}/report`} className="text-xs font-semibold text-violet-600 hover:underline">{t('{shown} sur {total} — voir le rapport complet', { shown: recipients.length, total: recipientsPage.total })}</Link>}</div>
        {recipients.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-400 dark:text-slate-500">{t('Aucun destinataire pour le moment.')}</p>
        ) : (
          // Same technique as CampaignRow.tsx (the campaigns list): a CSS grid that only gets column tracks
          // from `lg:` upward — below that it's naturally one column per field, each self-labeled via the
          // `lg:hidden` tag, so a phone gets labeled stacked cards instead of a table forced into
          // horizontal scroll.
          <ul>
            <li aria-hidden className={`hidden gap-x-4 border-b border-slate-100 bg-slate-50/60 px-6 py-3 dark:border-slate-800 dark:bg-slate-800 lg:grid ${RECIPIENT_GRID}`}>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Employé')}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Email')}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Statut')}</span>
              {showStrength && <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Robustesse du mot de passe')}</span>}
            </li>
            {recipients.map((r) => (
              <li key={r.recipientId} className={`grid gap-x-4 gap-y-2 border-t border-slate-100 px-6 py-3 dark:border-slate-800 lg:items-center ${RECIPIENT_GRID}`}>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Employé')}</p>
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{r.name}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Email')}</p>
                  <p className="truncate text-sm text-slate-500 dark:text-slate-400">{r.email}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Statut')}</p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{r.status in statusLabels ? t(statusLabels[r.status]) : r.status}{r.submitted && <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">{t('Identifiants compromis')}</span>}</p>
                </div>
                {showStrength && (
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 lg:hidden">{t('Robustesse du mot de passe')}</p>
                    <PasswordStrengthBadge level={r.passwordStrength} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {confirming === 'launch' && (
        <ConfirmActionDialog
          title={t('Lancer cette campagne ?')}
          description={t('Les e-mails de simulation partent dès la confirmation.')}
          subject={campaign.name}
          stats={[{ label: t('Destinataires'), value: String(campaign.recipientCount) }]}
          notice={t('Les envois ne peuvent pas être rappelés une fois partis.')}
          confirmLabel={t('Lancer maintenant')} pending={launchMutation.isPending} onCancel={() => setConfirming(null)} onConfirm={() => launchMutation.mutate()}
        />
      )}
      {confirming === 'cancel' && (
        <ConfirmActionDialog tone="danger" title={t('Annuler cette campagne ?')} description={t('« {name} » sera arrêtée : plus aucun e-mail ne partira.', { name: campaign.name })} details={[t('Les résultats déjà collectés sont conservés.'), t('Cette action ne peut pas être défaite.')]} confirmLabel={t('Annuler la campagne')} pending={cancelMutation.isPending} onCancel={() => setConfirming(null)} onConfirm={() => cancelMutation.mutate()} />
      )}
      {deleting && <DeleteCampaignDialog campaign={{ name: campaign.name, status: campaign.status, recipientCount: campaign.recipientCount, metrics: campaign.metrics }} pending={deleteMutation.isPending} onCancel={() => setDeleting(false)} onConfirm={() => deleteMutation.mutate()} />}
    </div>
  );
}
