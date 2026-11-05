"use client";

import Link from 'next/link';
import { ChevronDown, Mail, MoreHorizontal, Search, ShieldAlert, Trophy } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { groupReports, matchesSearch, pointsWithdrawn, reportsToRequalify, SOURCE_LABELS, VERDICT_LABELS, type RealReport, type ReportGroup, type Verdict } from '../../../lib/real-reports';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { DropdownMenu } from '../../../components/ui/DropdownMenu';

/** The API returns the most recent 200 reports (ReportButtonService.list). */
const LIST_LIMIT = 200;

type Tab = 'pending' | 'done' | 'all';
type Change = { group: ReportGroup; verdict: Verdict };

const VERDICT_TONE: Record<Verdict | 'MIXED', string> = {
  PENDING: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
  CONFIRMED_PHISHING: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30',
  SPAM: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  LEGITIMATE: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
  MIXED: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
};
const verdictText = (v: Verdict | 'MIXED') => (v === 'MIXED' ? 'Qualifications différentes' : VERDICT_LABELS[v]);
const formatDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function VerdictBadge({ verdict }: { verdict: Verdict | 'MIXED' }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${VERDICT_TONE[verdict]}`}>{verdictText(verdict)}</span>;
}

/** What happened to the reporter's points, for a confirmed report — said, never left to guess. */
function pointsNote(report: RealReport) {
  if (report.verdict !== 'CONFIRMED_PHISHING') return null;
  if (report.pointsAwarded) return 'Points crédités';
  if (!report.employeeMatched) return 'Pas de points : l’auteur n’est rattaché à aucun employé';
  return 'Pas de points : plafond de la semaine atteint, message déjà compté ou Cyber League désactivée';
}

export default function PhishingReportsPage() {
  const { hasPermission } = useAuth();
  const canView = hasPermission('reports.view');
  const canTriage = hasPermission('reports.triage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Change | null>(null);

  const { data: reports, isLoading, error } = useQuery<RealReport[]>({ queryKey: ['report-button', 'reports'], queryFn: () => apiFetch('/report-button/reports'), enabled: canView });
  const groups = useMemo(() => groupReports(reports ?? []), [reports]);
  const pendingGroups = groups.filter((g) => g.pending.length > 0).length;
  // Opens on what needs doing; once everything is qualified, on the whole history.
  const activeTab: Tab = tab ?? (pendingGroups > 0 ? 'pending' : 'all');
  const visible = groups
    .filter((g) => (activeTab === 'pending' ? g.pending.length > 0 : activeTab === 'done' ? g.pending.length === 0 : true))
    .filter((g) => matchesSearch(g, search));

  /**
   * A message still to qualify: one request — the API also qualifies the other reports of the same message that are still
   * to qualify (and only those: a report someone already qualified is left as it is). An already-qualified message: each
   * report not yet at the new verdict, one by one (points withdrawn or credited by the API for each).
   */
  const qualify = useMutation({
    mutationFn: async ({ group, verdict }: Change) => {
      if (group.pending.length > 0 && verdict !== 'PENDING') {
        return apiFetch<{ updated: number; pointsAwarded: number }>(`/report-button/reports/${encodeURIComponent(group.pending[0].id)}`, { method: 'PATCH', body: JSON.stringify({ verdict, applyToSameMessage: group.identified }) });
      }
      let updated = 0, pointsAwarded = 0;
      for (const report of reportsToRequalify(group, verdict)) {
        const result = await apiFetch<{ updated: number; pointsAwarded: number }>(`/report-button/reports/${encodeURIComponent(report.id)}`, { method: 'PATCH', body: JSON.stringify({ verdict, applyToSameMessage: false }) });
        updated += result.updated; pointsAwarded += result.pointsAwarded;
      }
      return { updated, pointsAwarded };
    },
    onMutate: ({ group }) => setBusy(group.key),
    onSuccess: (r, { verdict }) => {
      const what = verdict === 'PENDING' ? `${plural(r.updated, 'signalement remis', 'signalements remis')} à qualifier` : `${plural(r.updated, 'signalement qualifié', 'signalements qualifiés')} « ${VERDICT_LABELS[verdict]} »`;
      toast.success(r.pointsAwarded > 0 ? `${what} — ${plural(r.pointsAwarded, 'employé crédité', 'employés crédités')} de points Cyber League.` : `${what}.`);
      setConfirming(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Qualification impossible'),
    onSettled: () => { setBusy(null); void queryClient.invalidateQueries({ queryKey: ['report-button', 'reports'] }); },
  });

  // Withdrawing credited points is the one consequential change: asked first. Everything else applies at once (and can be undone).
  function change(group: ReportGroup, verdict: Verdict) {
    if (pointsWithdrawn(group, verdict) > 0) setConfirming({ group, verdict });
    else qualify.mutate({ group, verdict });
  }
  const toggle = (key: string) => setOpen((prev) => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  if (!canView) {
    return <EmptyState icon={ShieldAlert} title="Accès restreint" description="Vous n’avez pas les droits nécessaires pour voir les signalements." />;
  }

  const segment = (active: boolean) => `min-h-8 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`;

  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Signalements</h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">Les e-mails que vos employés ont signalés avec le bouton « Signaler » et qui ne viennent pas d’une simulation Humely : de vraies menaces possibles, à qualifier. Les signalements de simulations, eux, apparaissent dans le rapport de la campagne.</p>
        <details className="group mt-2 max-w-3xl text-xs leading-5 text-slate-500 dark:text-slate-400">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100 [&::-webkit-details-marker]:hidden"><Trophy size={13} aria-hidden className="text-amber-500" />Qualification et points Cyber League<ChevronDown size={13} aria-hidden className="transition group-open:rotate-180 motion-reduce:transition-none" /></summary>
          <p className="mt-1.5">Un message qualifié « Phishing confirmé » rapporte des points Cyber League à chaque employé qui l’a signalé (au plus 2 par semaine, un même message une seule fois). Spam ou e-mail légitime : aucun point, et jamais de pénalité — signaler de bonne foi n’est jamais sanctionné. Revenir sur un « Phishing confirmé » retire les points crédités.</p>
        </details>
      </header>

      {isLoading && <div role="status" className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}<span className="sr-only">Chargement des signalements…</span></div>}
      {error && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Les signalements n’ont pas pu se charger. Rechargez la page ; si le problème persiste, contactez le support.</p>}

      {!isLoading && !error && groups.length === 0 && (
        <EmptyState
          icon={Mail}
          title="Aucun signalement pour l’instant"
          description="Dès qu’un employé signale un e-mail suspect qui n’est pas une simulation, il apparaît ici pour être qualifié."
          action={hasPermission('organization.settings.manage') ? <Link href="/settings/report-button" className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Configurer le bouton « Signaler »</Link> : undefined}
        />
      )}

      {!isLoading && !error && groups.length > 0 && (
        <>
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="flex w-fit gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900" role="group" aria-label="Afficher">
              <button type="button" aria-pressed={activeTab === 'pending'} onClick={() => setTab('pending')} className={segment(activeTab === 'pending')}>À qualifier{pendingGroups > 0 ? ` (${pendingGroups})` : ''}</button>
              <button type="button" aria-pressed={activeTab === 'done'} onClick={() => setTab('done')} className={segment(activeTab === 'done')}>Qualifiés</button>
              <button type="button" aria-pressed={activeTab === 'all'} onClick={() => setTab('all')} className={segment(activeTab === 'all')}>Tous</button>
            </div>
            <div className="relative min-w-0 flex-1">
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <label htmlFor="reports-search" className="sr-only">Rechercher</label>
              <input id="reports-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Objet, expéditeur, employé…" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
            </div>
          </div>

          <p aria-live="polite" className="text-xs text-slate-500 dark:text-slate-400">
            {plural(visible.length, 'message', 'messages')} · {plural(visible.reduce((n, g) => n + g.reports.length, 0), 'signalement', 'signalements')}
            {(reports?.length ?? 0) >= LIST_LIMIT && <> · seuls les {LIST_LIMIT} signalements les plus récents sont affichés</>}
          </p>

          {visible.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{search ? 'Aucun message ne correspond à cette recherche.' : activeTab === 'pending' ? 'Rien à qualifier : tous les signalements ont été traités.' : 'Aucun message qualifié pour l’instant.'}</p>
              <button type="button" onClick={() => { setSearch(''); setTab('all'); }} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Voir tous les signalements</button>
            </div>
          )}

          <ul className="space-y-3">
            {visible.map((group) => {
              const isOpen = open.has(group.key);
              const isBusy = busy === group.key;
              const others = group.reporters.length - 1;
              const detailsId = `report-details-${group.reports[0].id}`;
              return (
                <li key={group.key} className={`rounded-2xl border bg-white dark:bg-slate-900 ${group.pending.length > 0 ? 'border-amber-200 dark:border-amber-500/30' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <VerdictBadge verdict={group.verdict} />
                        {group.reports.length > 1 && <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{plural(group.reports.length, 'signalement', 'signalements')}</span>}
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">{group.reports.length > 1 ? 'Dernier le ' : ''}{formatDate(group.latestAt)}</span>
                      </div>
                      <p className="mt-1.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100" title={group.subject ?? undefined}>{group.subject || <span className="font-normal italic text-slate-500 dark:text-slate-400">(sans objet)</span>}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        De <span className="font-medium text-slate-700 dark:text-slate-300">{group.senderEmail || 'expéditeur inconnu'}</span> · signalé par {group.reporters[0]}{others > 0 ? ` et ${plural(others, 'autre', 'autres')}` : ''} · {group.sources.map((s) => SOURCE_LABELS[s]).join(', ')}
                      </p>
                      {group.pending.length > 0 && group.pending.length < group.reports.length && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{plural(group.pending.length, 'signalement reste', 'signalements restent')} à qualifier ; les autres le sont déjà.</p>}
                      {group.verdict === 'CONFIRMED_PHISHING' && <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{group.pointsAwarded > 0 ? `Points Cyber League crédités à ${plural(group.pointsAwarded, 'employé', 'employés')}` : 'Aucun point crédité — détail dans les signalements'}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canTriage && group.pending.length > 0 && (
                        <div role="group" aria-label={`Qualifier « ${group.subject ?? 'sans objet'} »`} className="flex flex-wrap gap-2">
                          <button type="button" disabled={isBusy} onClick={() => change(group, 'CONFIRMED_PHISHING')} className="min-h-9 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50">Phishing confirmé</button>
                          <button type="button" disabled={isBusy} onClick={() => change(group, 'SPAM')} className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Spam</button>
                          <button type="button" disabled={isBusy} onClick={() => change(group, 'LEGITIMATE')} className="min-h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Légitime</button>
                        </div>
                      )}
                      {canTriage && group.pending.length === 0 && (
                        <DropdownMenu
                          ariaLabel={`Modifier la qualification de « ${group.subject ?? 'sans objet'} »`}
                          trigger={<span className="flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-600 dark:text-slate-300">{isBusy ? 'En cours…' : 'Modifier'}<MoreHorizontal size={15} aria-hidden /></span>}
                          items={(['CONFIRMED_PHISHING', 'SPAM', 'LEGITIMATE', 'PENDING'] as Verdict[])
                            .filter((v) => v !== group.verdict)
                            .map((v) => ({ label: v === 'PENDING' ? 'Remettre à qualifier' : VERDICT_LABELS[v], onClick: () => change(group, v), disabled: isBusy }))}
                        />
                      )}
                      <button type="button" onClick={() => toggle(group.key)} aria-expanded={isOpen} aria-controls={detailsId} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800">
                        Détail<ChevronDown size={14} aria-hidden className={`transition motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <ul id={detailsId} className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                      {group.reports.map((r) => (
                        <li key={r.id} className="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-3">
                          <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-200">{r.reporterEmail}</span>
                          <span className="text-slate-500 dark:text-slate-400">{formatDate(r.createdAt)} · {SOURCE_LABELS[r.source]}</span>
                          <span className="flex flex-wrap items-center gap-2"><VerdictBadge verdict={r.verdict} />{pointsNote(r) && <span className="text-[11px] text-slate-500 dark:text-slate-400">{pointsNote(r)}</span>}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        onConfirm={() => confirming && qualify.mutate(confirming)}
        pending={qualify.isPending}
        tone="warning"
        title={confirming?.verdict === 'PENDING' ? 'Remettre ce message à qualifier ?' : `Qualifier ce message « ${confirming ? VERDICT_LABELS[confirming.verdict] : ''} » ?`}
        description={confirming ? `« ${confirming.group.subject ?? 'sans objet'} »` : undefined}
        consequences={confirming ? [`Les points Cyber League crédités pour ce message seront retirés à ${plural(pointsWithdrawn(confirming.group, confirming.verdict), 'employé', 'employés')}.`, 'Aucune pénalité au-delà : signaler de bonne foi n’est jamais sanctionné.'] : undefined}
        confirmLabel="Changer la qualification"
      />
    </div>
  );
}
