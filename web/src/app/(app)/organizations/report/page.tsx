"use client";

import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BarChart3, Download, Loader2, Mail } from 'lucide-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { downloadPortfolioReport } from '../../../../lib/portfolio-download';
import { apiScopeBody } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';
import { useToast } from '../../../../lib/toast-context';
import {
  DATA_STATE_TEXT, LEVEL_TEXT, STATE_ORDER, TREND_TEXT, changeText, filterByState, levelSegments, pct, rateBasis, sortReportRows, staleDays,
  type DataState, type ReportOverview, type ReportSortKey,
} from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CHANGE_TONE = { good: 'text-emerald-800 dark:text-emerald-300', bad: 'text-rose-700 dark:text-rose-300', flat: 'text-slate-600 dark:text-slate-400', none: 'text-slate-600 dark:text-slate-400' } as const;
const STATE_TONE: Record<DataState, string> = { MEASURED: 'text-emerald-800 dark:text-emerald-300', INSUFFICIENT: 'text-amber-800 dark:text-amber-300', MASKED: 'text-slate-700 dark:text-slate-300', NONE: 'text-slate-700 dark:text-slate-300' };
const COLUMNS: Array<{ key: ReportSortKey; label: string; align?: 'right' }> = [
  { key: 'name', label: 'Client' }, { key: 'score', label: 'Risque', align: 'right' }, { key: 'change30d', label: 'Évolution 30 j', align: 'right' },
  { key: 'clickRate', label: 'Clic', align: 'right' }, { key: 'reportRate', label: 'Signalement', align: 'right' }, { key: 'trainingRate', label: 'Formations', align: 'right' },
];
const card = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

/** A figure and the counts it comes from: a percentage is never a bare number. */
function Rate({ label, value, basis, hint }: { label: string; value: number | null; basis: string | null; hint: string }) {
  return (
    <div className={`${card} px-4 py-3`}>
      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{value === null ? '—' : `${value} %`}</dd>
      <dd className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{value === null ? 'Pas de chiffre : aucun message ou aucune formation à compter.' : basis}</dd>
      <dd className="sr-only">{hint}</dd>
    </div>
  );
}

/**
 * "Rapport consolidé" — the human-risk posture of a SET of clients, on one scope and one measure. Three rules make the figures trustworthy:
 *  1. Rates are computed from the counts (Σ clicks / Σ messages), never by averaging the clients' percentages — a client of 400 people weighs 400 times one of 1.
 *  2. A client without a score is never "zero risk": it is shown as never calculated, insufficient data or masked, and counted apart.
 *  3. Each row says the date of ITS calculation (and when it is old): the portfolio mixes dates, and says so.
 */
function ReportPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { scope } = useScope();
  const [search, setSearch] = useState('');
  const [states, setStates] = useState<DataState[]>([]);
  const [sort, setSort] = useState<{ key: ReportSortKey; direction: 'asc' | 'desc' }>({ key: 'score', direction: 'desc' });
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);

  const body = apiScopeBody(scope);
  const { data, isLoading, isError, isFetching, refetch } = useQuery<ReportOverview>({
    queryKey: ['portfolio-report', body], placeholderData: keepPreviousData,
    queryFn: () => apiFetch('/portfolio/report', { method: 'POST', body: JSON.stringify(body) }),
  });
  const digest = useQuery<{ enabled: boolean; lastSentPeriod: string | null }>({ queryKey: ['portfolio-digest'], queryFn: () => apiFetch('/portfolio/digest') });
  const digestMutation = useMutation({
    mutationFn: (enabled: boolean) => apiFetch<{ enabled: boolean }>('/portfolio/digest', { method: 'PUT', body: JSON.stringify({ enabled }) }),
    onSuccess: (r) => { void queryClient.invalidateQueries({ queryKey: ['portfolio-digest'] }); toast.success(r.enabled ? 'Résumé mensuel activé.' : 'Résumé mensuel désactivé.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Réglage impossible'),
  });
  const sendNow = useMutation({
    mutationFn: () => apiFetch<{ sent: boolean; reason?: string }>('/portfolio/digest/send-now', { method: 'POST', body: '{}' }),
    onSuccess: (r) => { if (r.sent) toast.success('Résumé envoyé à votre adresse.'); else toast.error(r.reason === 'TOO_SOON' ? 'Un résumé vient d’être envoyé : patientez une minute.' : 'Le résumé n’a pas pu être remis (aucun serveur d’envoi configuré ?).'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Envoi impossible'),
  });

  const now = useMemo(() => new Date(), []);
  const shown = useMemo(() => {
    const filtered = filterByState(data?.rows ?? [], states).filter((r) => !search.trim() || norm(r.name).includes(norm(search)));
    return sortReportRows(filtered, sort.key, sort.direction);
  }, [data, search, states, sort]);
  const narrowed = Boolean(search.trim()) || states.length > 0;
  const s = data?.summary;

  async function save(format: 'csv' | 'pdf') {
    setBusy(format);
    try {
      // What is downloaded is what is on screen: the filtered rows when a filter is on, else the whole scope.
      const out = await downloadPortfolioReport(format, narrowed ? { ids: shown.map((r) => r.organizationId) } : body);
      toast.success(`Fichier ${format.toUpperCase()} téléchargé (${out.clients} client${out.clients > 1 ? 's' : ''}${out.excluded ? `, ${out.excluded} non repris` : ''}).`);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Téléchargement impossible'); } finally { setBusy(null); }
  }
  const ariaSort = (key: ReportSortKey) => (sort.key === key ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none');
  const segments = s ? levelSegments(s) : [];
  const measuredTotal = segments.reduce((t, x) => t + x.count, 0);

  return (
    <PortfolioShell
      title="Rapport consolidé" shown={data ? data.rows.length : null}
      description="Le risque humain, les comportements et les formations de vos clients, sur un même périmètre."
      actions={(['csv', 'pdf'] as const).map((f) => (
        <button key={f} type="button" onClick={() => void save(f)} disabled={busy !== null || !data || shown.length === 0} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">
          {busy === f ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download size={13} aria-hidden />}{f === 'csv' ? 'CSV' : 'PDF'}{narrowed ? ' (filtre)' : ''}
        </button>
      ))}
    >
      {isLoading ? <PageLoading />
        : isError || !data ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">Le rapport n’a pas pu être chargé. Aucun chiffre n’est affiché plutôt qu’un chiffre faux. <button type="button" onClick={() => void refetch()} className="font-semibold underline underline-offset-2">Réessayer</button></div>
        : data.rows.length === 0 && data.excluded === 0 ? <EmptyState icon={BarChart3} title="Rien à consolider dans ce périmètre" description="Aucun client ouvert dont vous puissiez lire le risque." />
        : (
          <div className={isFetching ? 'opacity-70 transition-opacity' : ''}>
            <section aria-labelledby="measure-title" className="space-y-3">
              <h3 id="measure-title" className="sr-only">Mesure</h3>
              <p className="text-sm text-slate-800 dark:text-slate-200"><strong>{s!.clients}</strong> client{s!.clients > 1 ? 's' : ''} dans ce périmètre : <strong>{s!.measured}</strong> mesuré{s!.measured > 1 ? 's' : ''}{s!.insufficient > 0 && <>, {s!.insufficient} avec données insuffisantes</>}{s!.masked > 0 && <>, {s!.masked} masqué{s!.masked > 1 ? 's' : ''}</>}{s!.none > 0 && <>, {s!.none} jamais calculé{s!.none > 1 ? 's' : ''}</>}.
                {data.excluded > 0 && <span className="text-slate-700 dark:text-slate-300"> {data.excluded} autre{data.excluded > 1 ? 's' : ''} non repris : vos droits n’y donnent pas accès au risque.</span>}</p>
              <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Rate label="Taux de clic (90 j)" value={s!.totals.clickRate} basis={rateBasis(s!.totals.clicks, s!.totals.exposures, 'messages')} hint="Clics sur le nombre de messages simulés reçus, tous clients confondus." />
                <Rate label="Signalement (90 j)" value={s!.totals.reportRate} basis={rateBasis(s!.totals.reported, s!.totals.exposures, 'messages')} hint="Signalements sur le nombre de messages simulés reçus." />
                <Rate label="Formations terminées" value={s!.totals.trainingRate} basis={rateBasis(s!.totals.trainingCompleted, s!.totals.trainingAssigned, 'formations')} hint="Formations terminées sur formations assignées." />
                <div className={`${card} px-4 py-3`}>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">Risque (0-100)</dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{s!.medianScore === null ? '—' : s!.medianScore}<span className="ml-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">médiane</span></dd>
                  <dd className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{s!.averageScore === null ? 'Aucun client mesuré.' : `Moyenne ${s!.averageScore} — un client = une voix. Plus bas = mieux.`}</dd>
                </div>
              </dl>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Les taux additionnent les comptes de {s!.totals.clients} client{s!.totals.clients > 1 ? 's' : ''} puis divisent une seule fois : ils ne sont pas la moyenne des pourcentages de chacun. Période : 90 jours glissants jusqu’au dernier calcul de chaque client (sa date figure dans le tableau). Un score n’est pas additif : on donne la médiane et la moyenne par client.</p>
            </section>

            <section aria-labelledby="levels-title" className={`${card} mt-4 p-4`}>
              <h3 id="levels-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Où en sont vos clients</h3>
              <div role="img" aria-label={`Répartition des ${measuredTotal} clients par niveau de risque : ${segments.filter((x) => x.count > 0).map((x) => `${x.count} ${x.label.toLowerCase()}`).join(', ')}`} className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                {segments.filter((x) => x.count > 0).map((x) => <span key={x.key} className={x.tone} style={{ width: `${(x.count / Math.max(1, measuredTotal)) * 100}%` }} />)}
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                {segments.map((x) => <li key={x.key} className="inline-flex items-center gap-1.5"><span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${x.tone}`} />{x.label} <strong className="tabular-nums">{x.count}</strong></li>)}
              </ul>
              <p className="mt-3 text-xs text-slate-700 dark:text-slate-300">Évolution sur 30 jours : <strong>{s!.improving}</strong> en amélioration · <strong>{s!.stable}</strong> stable{s!.stable > 1 ? 's' : ''} · <strong>{s!.deteriorating}</strong> en dégradation · {s!.clients - s!.improving - s!.stable - s!.deteriorating} sans tendance mesurable.</p>
            </section>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label htmlFor="report-search" className="sr-only">Filtrer les clients du rapport</label>
              <input id="report-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filtrer par nom" className="h-9 w-full max-w-[200px] rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900" />
              <div role="group" aria-label="Filtrer par état des données" className="flex flex-wrap gap-1.5">
                {STATE_ORDER.filter((st) => data.rows.some((r) => r.dataState === st)).map((st) => (
                  <button key={st} type="button" aria-pressed={states.includes(st)} title={DATA_STATE_TEXT[st].hint} onClick={() => setStates((cur) => (cur.includes(st) ? cur.filter((x) => x !== st) : [...cur, st]))} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${states.includes(st) ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{DATA_STATE_TEXT[st].label}<span className="tabular-nums">{data.rows.filter((r) => r.dataState === st).length}</span></button>
                ))}
              </div>
              {narrowed && <span className="text-xs text-slate-700 dark:text-slate-300">Les fichiers ne reprendront que ces {shown.length} client{shown.length > 1 ? 's' : ''}.</span>}
            </div>

            <div className={`${card} mt-3 overflow-hidden`}>
              <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Chiffres de chaque client">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <caption className="sr-only">Risque, évolution, taux de clic, de signalement et de formation de chaque client, avec l’état de ses données et la date de son dernier calcul.</caption>
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      {COLUMNS.map((c) => (
                        <th key={c.key} scope="col" aria-sort={ariaSort(c.key)} className={`px-3 py-3 first:px-4 ${c.align === 'right' ? 'text-right' : ''}`}>
                          <button type="button" onClick={() => setSort((p) => ({ key: c.key, direction: p.key === c.key && p.direction === 'desc' ? 'asc' : 'desc' }))} className="inline-flex min-h-8 items-center gap-1 uppercase tracking-wider outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:text-slate-100">
                            {c.label}{sort.key === c.key && (sort.direction === 'asc' ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {shown.map((r) => {
                      const change = changeText(r.change30d);
                      const old = staleDays(r.calculatedOn, now);
                      const counts = r.counts;
                      return (
                        <tr key={r.organizationId}>
                          <th scope="row" className="px-4 py-2.5 text-left font-normal">
                            <Link href={`/organizations/${r.organizationId}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{r.name}</Link>
                            {r.status !== 'ACTIVE' && <span className="ml-2 text-xs text-slate-600 dark:text-slate-400">Suspendue</span>}
                            <span className={`block text-[11px] ${STATE_TONE[r.dataState]}`} title={DATA_STATE_TEXT[r.dataState].hint}>
                              {DATA_STATE_TEXT[r.dataState].label}
                              {r.dataState === 'MEASURED' && r.population !== null && r.measured !== null && <span className="text-slate-600 dark:text-slate-400"> · {r.measured}/{r.population} personnes</span>}
                              {r.calculatedOn && <span className={old ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}> · calculé le {new Date(r.calculatedOn).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}{old ? ` (il y a ${old} jours)` : ''}</span>}
                            </span>
                            {r.trend && r.dataState === 'MEASURED' && <span className="block text-[11px] text-slate-600 dark:text-slate-400">{TREND_TEXT[r.trend]}</span>}
                          </th>
                          <td className="px-3 py-2.5 text-right tabular-nums">{r.score === null ? <span className="text-xs text-slate-600 dark:text-slate-400">{r.dataState === 'MEASURED' ? '—' : DATA_STATE_TEXT[r.dataState].label}</span> : <><span className="font-bold text-slate-950 dark:text-slate-100">{r.score}</span>{r.level && <span className="block text-[11px] text-slate-600 dark:text-slate-400">{LEVEL_TEXT[r.level] ?? r.level}</span>}</>}</td>
                          <td className={`px-3 py-2.5 text-right text-xs font-semibold ${CHANGE_TONE[change.tone]}`}>{change.text}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{pct(r.clickRate)}{counts && counts.exposures > 0 && <span className="block text-[11px] text-slate-600 dark:text-slate-400">{rateBasis(counts.clicks, counts.exposures, 'msg')}</span>}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{pct(r.reportRate)}{counts && counts.exposures > 0 && <span className="block text-[11px] text-slate-600 dark:text-slate-400">{rateBasis(counts.reported, counts.exposures, 'msg')}</span>}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{pct(r.trainingRate)}{counts && counts.trainingAssigned > 0 && <span className="block text-[11px] text-slate-600 dark:text-slate-400">{rateBasis(counts.trainingCompleted, counts.trainingAssigned, 'form.')}</span>}</td>
                        </tr>
                      );
                    })}
                    {shown.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-400">Aucun client ne correspond à ces filtres.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">« — » : pas de chiffre. Un client sans score n’est pas « sans risque » : son état est dit à côté de son nom. Le fichier exige en plus le droit « Exporter les rapports » chez chaque client ; chaque export est inscrit dans l’historique du client.</p>
          </div>
        )}

      <section aria-labelledby="digest-title" className={`${card} p-5`}>
        <h3 id="digest-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Mail size={15} aria-hidden />Résumé mensuel par e-mail</h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Le 1<sup>er</sup> de chaque mois, un e-mail à votre adresse : score, taux, clients à traiter et risque le plus élevé, sur l’ensemble de vos clients. Désactivé tant que vous ne l’activez pas.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
            <input type="checkbox" checked={digest.data?.enabled ?? false} disabled={digest.isLoading || digestMutation.isPending} onChange={(e) => digestMutation.mutate(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
            Recevoir le résumé chaque mois
          </label>
          <button type="button" onClick={() => sendNow.mutate()} disabled={sendNow.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">
            {sendNow.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}M’envoyer le résumé maintenant
          </button>
        </div>
      </section>
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><ReportPage /></Suspense>;
}
