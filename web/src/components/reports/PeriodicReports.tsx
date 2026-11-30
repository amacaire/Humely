"use client";

import Link from 'next/link';
import { CalendarClock, CheckCircle2, CircleAlert, Clock, Download, Loader2, Lock, Mail, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { lockInfo, useEntitlements } from '../../lib/entitlements';
import { formatDateIn } from '../../lib/format-locale';
import { useT, type TFunction } from '../../lib/i18n';
import { downloadSnapshotPdf } from '../../lib/report-pdf';
import { canResend, deliveryKind, hasReportFor, lastFullMonth, summaryTone, visibleReports, type DeliveryKind } from '../../lib/report-periodic';
import type { ReportSchedule, ReportSnapshotSummary } from '../../lib/report-overview';
import { useToast } from '../../lib/toast-context';
import { CARD, SectionHeading, Skeleton } from '../campaign-report/parts';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CreateReportDialog } from './CreateReportDialog';
import { DeliveryDetailDialog } from './DeliveryDetailDialog';
import { ScheduleDialog } from './ScheduleDialog';

const day = (iso: string, timeZone?: string) => formatDateIn(new Date(iso), { day: 'numeric', month: 'long', ...(timeZone ? { timeZone } : {}) });
const shortDay = (iso: string, timeZone?: string) => formatDateIn(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric', ...(timeZone ? { timeZone } : {}) });

const CHIP: Record<'good' | 'alert' | 'watch' | 'neutral', string> = {
  good: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  alert: 'bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  watch: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
};

function chipFor(t: TFunction, kind: DeliveryKind, r: ReportSnapshotSummary): { text: string; tone: keyof typeof CHIP } {
  const d = r.delivery;
  switch (kind) {
    case 'sent': return { text: t('{count, plural, one {Envoyé à # personne} other {Envoyé à # personnes}}', { count: d?.deliveredTo ?? 0 }), tone: 'good' };
    case 'legacy-sent': return { text: t('Envoyé le {date}', { date: shortDay(r.emailedAt ?? r.createdAt) }), tone: 'good' };
    case 'partial': return { text: t('Envoi partiel : {sent} sur {total}', { sent: d?.deliveredTo ?? 0, total: d?.recipientsNow ?? 0 }), tone: summaryTone('partial') };
    case 'failed': return { text: t('Échec de l’envoi'), tone: 'alert' };
    case 'pending': return { text: t('Envoi en cours'), tone: 'neutral' };
    default: return { text: t('Non envoyé'), tone: 'neutral' };
  }
}

/**
 * « Rapports périodiques » — the record of what was reported, and how it was sent. One place for the whole life of a periodic report: the schedule as it REALLY is (never shown
 * active when nothing would be sent), the frozen reports of finished months and quarters, and for each its delivery — who got it, who did not and why, with a resend that never
 * mails anyone twice. A frozen report keeps its figures (their detail page and PDF never change) and its address, so e-mails already sent keep working.
 */
export function PeriodicReports() {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const { hasFeature } = useEntitlements();
  const canView = hasPermission('reports.view');
  const canExport = hasPermission('reports.export');
  const canManage = hasPermission('organization.settings.manage');
  const entitledFeature = hasFeature('reports.archive');

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState<ReportSnapshotSummary | null>(null);
  const [detail, setDetail] = useState<ReportSnapshotSummary | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const retry = (count: number, cause: unknown) => !(cause instanceof HttpError && cause.status >= 400 && cause.status < 500) && count < 2;
  const schedule = useQuery<ReportSchedule>({ queryKey: ['report-schedule'], queryFn: () => apiFetch('/reports/schedule'), enabled: canView, retry });
  const entitled = schedule.data?.entitled ?? entitledFeature;
  const reports = useQuery<ReportSnapshotSummary[]>({ queryKey: ['report-snapshots'], queryFn: () => apiFetch('/reports/snapshots'), enabled: canView && entitled, retry });

  const invalidate = () => { void queryClient.invalidateQueries({ queryKey: ['report-snapshots'] }); void queryClient.invalidateQueries({ queryKey: ['report-schedule'] }); void queryClient.invalidateQueries({ queryKey: ['report-deliveries'] }); };

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/reports/snapshots/${id}`, { method: 'DELETE' }),
    onSuccess: () => { invalidate(); setDeleting(null); toast.success(t('Rapport supprimé.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Suppression impossible.')),
  });
  const resend = useMutation({
    mutationFn: (id: string) => apiFetch<{ sent: number; failed: number }>(`/reports/snapshots/${id}/resend`, { method: 'POST' }),
    onSuccess: (r) => { invalidate(); if (r.failed > 0) toast.error(t('{sent} envoyé(s), {failed} en échec : le détail indique pourquoi.', { sent: r.sent, failed: r.failed })); else toast.success(t('{count, plural, one {Rapport renvoyé à # personne.} other {Rapport renvoyé à # personnes.}}', { count: r.sent })); },
    onError: (cause) => { invalidate(); toast.error(cause instanceof Error ? cause.message : t('Renvoi impossible.')); },
  });
  const quick = useMutation({
    mutationFn: () => { const m = lastFullMonth(); return apiFetch('/reports/snapshots', { method: 'POST', body: JSON.stringify({ periodType: 'MONTH', year: m.year, month: m.month }) }); },
    onSuccess: () => { invalidate(); toast.success(t('Rapport créé.')); },
    onError: (cause) => toast.error(cause instanceof HttpError && cause.status === 409 ? t('Un rapport existe déjà pour cette période.') : t('Le rapport n’a pas pu être créé.')),
  });
  const download = async (r: ReportSnapshotSummary) => {
    setDownloading(r.id);
    try { await downloadSnapshotPdf(r.id); } catch (cause) { toast.error(cause instanceof Error ? cause.message : t('Téléchargement impossible.')); } finally { setDownloading(null); }
  };

  if (!canView) return null;
  const header = <SectionHeading id="rapports-title" title={t('Rapports périodiques')} description={t('La trace figée de chaque mois ou trimestre terminé — ce qui a été présenté ne change plus — et son envoi automatique à vos destinataires.')} />;
  const forbidden = (schedule.error ?? reports.error) instanceof HttpError && ((schedule.error ?? reports.error) as HttpError).status === 403;

  // The offer does not include the archive: say what it is for and which offer has it. The campaign-report e-mail stays configurable (it is not part of the archive).
  if (schedule.data && !schedule.data.entitled) {
    const info = lockInfo('feature', 'reports.archive', null);
    return (
      <section id="rapports" aria-labelledby="rapports-title" className="scroll-mt-24">
        {header}
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-4 p-6`}>
          <p className="flex min-w-0 flex-1 items-start gap-3 text-sm leading-6 text-slate-700 dark:text-slate-200"><Lock size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" /><span><span className="font-semibold text-slate-950 dark:text-slate-50">{info.requiredPlanName ? t('Inclus dans l’offre {plan}.', { plan: info.requiredPlanName }) : t('Non inclus dans votre offre.')}</span> {t('Les rapports périodiques archivent chaque mois ou trimestre et les envoient automatiquement à vos destinataires.')}</span></p>
          <div className="flex flex-wrap gap-2">
            <Link href="/settings/organization/subscription#offres" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Comparer les offres')}</Link>
            {canManage && <button type="button" onClick={() => setScheduleOpen(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Mail size={14} aria-hidden />{t('Rapports de campagne')}</button>}
          </div>
        </div>
        <ScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} schedule={schedule.data} canPeriodic={false} />
      </section>
    );
  }

  if (forbidden) return (
    <section id="rapports" aria-labelledby="rapports-title" className="scroll-mt-24">
      {header}
      <div className={`${CARD} px-6 py-6 text-sm leading-6 text-slate-600 dark:text-slate-300`}>{t('Les rapports périodiques portent sur toute l’organisation : ils ne sont pas accessibles avec un accès limité à certains groupes.')}</div>
    </section>
  );

  const loading = schedule.isLoading || reports.isLoading;
  const failed = (schedule.isError || reports.isError) && !loading;
  const s = schedule.data;
  const list = reports.data ?? [];
  const last = lastFullMonth();
  const { shown, hidden } = visibleReports(list, expanded);

  return (
    <section id="rapports" aria-labelledby="rapports-title" className="scroll-mt-24">
      {header}
      {loading && <div aria-busy="true" className={`${CARD} p-6`}><span className="sr-only">{t('Chargement des rapports périodiques…')}</span><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-4 h-24 w-full" /></div>}
      {failed && (
        <div role="alert" className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-5 text-sm`}>
          <p className="text-slate-700 dark:text-slate-200">{t('Les rapports périodiques n’ont pas pu être chargés.')}</p>
          <button type="button" onClick={() => { void schedule.refetch(); void reports.refetch(); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><RefreshCw size={13} aria-hidden />{t('Réessayer')}</button>
        </div>
      )}

      {s && !loading && !failed && (
        <div className="space-y-4">
          <ScheduleStrip schedule={s} canManage={canManage} canExport={canExport} onConfigure={() => setScheduleOpen(true)} onCreate={() => setCreateOpen(true)} />

          {list.length === 0 ? (
            <div className={`${CARD} flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between`}>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-950 dark:text-slate-50">{t('Aucun rapport périodique pour le moment')}</h3>
                <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">{s.state === 'active' ? t('Le premier sera généré automatiquement le {date} et couvrira {covers}. Vous pouvez aussi en créer un maintenant pour une période terminée.', { date: s.next ? day(s.next.at, s.timeZone) : '', covers: s.next?.covers ?? '' }) : t('Un rapport périodique garde une trace figée d’un mois ou d’un trimestre terminé. Créez le premier maintenant, ou programmez l’envoi pour qu’ils se génèrent seuls.')}</p>
              </div>
              {canExport && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => quick.mutate()} disabled={quick.isPending} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500">
                    {quick.isPending ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Plus size={14} aria-hidden />}{t('Générer le rapport du mois dernier')}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className={`${CARD} overflow-hidden`}>
              <ul aria-label={t('Rapports périodiques')} className="divide-y divide-slate-100 dark:divide-slate-800">
                {shown.map((r) => {
                  const kind = deliveryKind(r);
                  const chip = chipFor(t, kind, r);
                  return (
                    <li key={r.id} className="grid gap-x-6 gap-y-2 px-5 py-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_auto] md:items-center md:px-6">
                      <div className="min-w-0">
                        <Link href={`/reports/archive/${r.id}`} className="break-words text-sm font-semibold text-slate-950 underline-offset-2 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-100 dark:hover:text-violet-300">{r.name}</Link>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{t('{from} → {to}', { from: shortDay(r.periodFrom, r.timeZone), to: shortDay(new Date(new Date(r.periodTo).getTime() - 1).toISOString(), r.timeZone) })} · {t('généré le {date}', { date: shortDay(r.createdAt) })}</p>
                      </div>
                      <div className="min-w-0">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${CHIP[chip.tone]}`}>
                          {kind === 'failed' ? <CircleAlert size={12} aria-hidden /> : kind === 'pending' || kind === 'not-sent' ? <Clock size={12} aria-hidden /> : <CheckCircle2 size={12} aria-hidden />}{chip.text}
                        </span>
                        {kind === 'failed' && r.delivery?.lastError && <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{r.delivery.lastError}</p>}
                        {(kind === 'partial' || kind === 'failed') && canManage && <button type="button" onClick={() => setDetail(r)} className="mt-1 block text-xs font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{t('Voir qui l’a reçu')}</button>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 md:justify-end">
                        {canExport && canResend(r) && (
                          <button type="button" onClick={() => resend.mutate(r.id)} disabled={resend.isPending} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:text-violet-300 dark:hover:bg-violet-500/10">
                            {resend.isPending && resend.variables === r.id ? <Loader2 size={13} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Send size={13} aria-hidden />}{t('Renvoyer')}
                          </button>
                        )}
                        {canExport && <button type="button" onClick={() => void download(r)} disabled={downloading === r.id} aria-label={t('Télécharger {name} en PDF', { name: r.name })} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800">{downloading === r.id ? <Loader2 size={13} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Download size={13} aria-hidden />}PDF</button>}
                        {canExport && <button type="button" onClick={() => setDeleting(r)} aria-label={t('Supprimer {name}', { name: r.name })} title={t('Supprimer')} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-rose-50 hover:text-rose-700 focus-visible:ring-2 focus-visible:ring-rose-400 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"><Trash2 size={14} aria-hidden /></button>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-6 py-2.5 dark:border-slate-800">
                <p className="text-xs text-slate-600 dark:text-slate-400">{t('{count, plural, one {# rapport} other {# rapports}}', { count: list.length })}</p>
                <div className="flex flex-wrap gap-3">
                  {(hidden > 0 || expanded) && list.length > 6 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)} className="inline-flex min-h-9 items-center rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300">{expanded ? t('Réduire la liste') : t('Afficher les {count} autres rapports', { count: hidden })}</button>}
                  {canExport && !hasReportFor(list, last.year, last.month) && <button type="button" onClick={() => quick.mutate()} disabled={quick.isPending} className="inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-60 dark:text-violet-300"><Plus size={13} aria-hidden />{t('Générer le rapport du mois dernier')}</button>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <ScheduleDialog open={scheduleOpen} onClose={() => setScheduleOpen(false)} schedule={s} canPeriodic />
      <CreateReportDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <DeliveryDetailDialog report={detail} onClose={() => setDetail(null)} />
      <ConfirmDialog open={deleting !== null} onClose={() => setDeleting(null)} onConfirm={() => deleting && remove.mutate(deleting.id)} pending={remove.isPending} title={t('Supprimer ce rapport archivé ?')} description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={[t('Le rapport et ses chiffres figés sont supprimés définitivement, ainsi que l’historique de ses envois.'), t('Les campagnes et leurs résultats ne sont pas touchés : un nouveau rapport sur la même période peut être recréé.')]} confirmLabel={t('Supprimer définitivement')} />
    </section>
  );
}

/** The schedule as it really is: what will happen, when, to how many — and how the last report went. */
function ScheduleStrip({ schedule: s, canManage, canExport, onConfigure, onCreate }: { schedule: ReportSchedule; canManage: boolean; canExport: boolean; onConfigure: () => void; onCreate: () => void }) {
  const t = useT();
  const state = s.state;
  const tone = state === 'active' ? 'good' : state === 'no-recipients' ? 'watch' : 'neutral';
  const label = state === 'active' ? t('Envoi automatique actif') : state === 'no-recipients' ? t('Programmé mais inactif') : t('Envoi automatique désactivé');
  const frequency = s.frequency === 'MONTHLY' ? t('mensuel') : t('trimestriel');
  const lastText = s.lastReport && (s.lastReport.summary === 'sent' ? t('{name} : envoyé') : s.lastReport.summary === 'partial' ? t('{name} : envoi partiel') : s.lastReport.summary === 'failed' ? t('{name} : échec de l’envoi') : s.lastReport.summary === 'pending' ? t('{name} : envoi en cours') : t('{name} : non envoyé'));
  return (
    <div className={`${CARD} flex flex-wrap items-start justify-between gap-x-6 gap-y-3 p-5 md:p-6`}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${CHIP[tone]}`}><CalendarClock size={12} aria-hidden />{label}</span>
          {state === 'active' && <span className="text-sm text-slate-600 dark:text-slate-300">{t('Rapport {frequency} · {count, plural, one {# destinataire} other {# destinataires}}', { frequency, count: s.recipientCount })}</span>}
        </p>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700 dark:text-slate-200">
          {state === 'active' && s.next && t('Prochain rapport le {date}, dès {hour} h (heure de {zone}) : il couvrira {covers}.', { date: day(s.next.at, s.timeZone), hour: s.generationHour, zone: s.timeZone, covers: s.next.covers })}
          {state === 'no-recipients' && t('Aucune adresse n’est configurée : rien ne sera généré ni envoyé tant qu’un destinataire n’est pas ajouté.')}
          {state === 'off' && t('Les rapports ne sont pas générés automatiquement : vous les créez à la demande. Programmez l’envoi pour recevoir chaque mois ou trimestre sans y penser.')}
        </p>
        {s.lastReport && lastText && <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{t('Dernier rapport')} — {lastText.replace('{name}', s.lastReport.name)}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {canManage && <button type="button" onClick={onConfigure} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><Mail size={14} aria-hidden />{state === 'off' ? t('Programmer l’envoi') : t('Modifier la programmation')}</button>}
        {canExport && <button type="button" onClick={onCreate} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={14} aria-hidden />{t('Créer un rapport')}</button>}
      </div>
    </div>
  );
}
