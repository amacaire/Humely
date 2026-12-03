"use client";

import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BarChart3, ChevronDown, Download, Loader2, Mail } from 'lucide-react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { downloadPortfolioReport } from '../../../../lib/portfolio-download';
import { apiScopeBody } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';
import { useToast } from '../../../../lib/toast-context';
import {
  DATA_STATE_TEXT, LEVEL_TEXT, accompaniments, changeText, coverageParts, measuredLevelSegments, pct, rateBasis, sortReportRows, staleDays, trendParts,
  type DataState, type ReportOverview, type ReportRow, type ReportSortKey,
} from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { MetricStrip, Note, SearchField, StateLabel, control, focus, panel, rowLink } from '../../../../components/portfolio/kit';

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const CHANGE_TONE = { good: 'text-emerald-800 dark:text-emerald-300', bad: 'text-rose-700 dark:text-rose-300', flat: 'text-slate-600 dark:text-slate-400', none: 'text-slate-600 dark:text-slate-400' } as const;
const SORTS: Array<{ key: ReportSortKey; label: string; first: 'asc' | 'desc' }> = [
  { key: 'score', label: 'Risque (le plus élevé d’abord)', first: 'desc' }, { key: 'change30d', label: 'Évolution (dégradation d’abord)', first: 'desc' }, { key: 'clickRate', label: 'Taux de clic (le plus élevé d’abord)', first: 'desc' },
  { key: 'reportRate', label: 'Signalement (le plus faible d’abord)', first: 'asc' }, { key: 'trainingRate', label: 'Formations (le plus faible d’abord)', first: 'asc' }, { key: 'name', label: 'Nom (A → Z)', first: 'asc' },
];
const GRID = 'lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]';
const mini = 'mr-1.5 text-xs text-slate-600 dark:text-slate-400 lg:hidden';
const fr = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/** A bar cut in parts that each say what they are; the figures are written next to it, so the bar is never the only way to read them. */
function PartsBar({ label, parts, empty }: { label: string; parts: Array<{ key: string; label: string; count: number; tone: string }>; empty?: string }) {
  const total = parts.reduce((t, p) => t + p.count, 0);
  return (
    <div>
      {total === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">{empty ?? 'Rien à répartir.'}</p> : (
        <div role="img" aria-label={`${label} : ${parts.filter((p) => p.count > 0).map((p) => `${p.count} ${p.label.toLowerCase()}`).join(', ')}`} className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          {parts.filter((p) => p.count > 0).map((p) => <span key={p.key} className={p.tone} style={{ width: `${(p.count / total) * 100}%` }} />)}
        </div>
      )}
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700 dark:text-slate-300">
        {parts.map((p) => <li key={p.key} className="inline-flex items-center gap-1.5"><span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${p.tone}`} />{p.label}<strong className="font-semibold tabular-nums text-slate-950 dark:text-slate-100">{p.count}</strong></li>)}
      </ul>
    </div>
  );
}

function MeasuredRow({ r, now }: { r: ReportRow; now: Date }) {
  const change = changeText(r.change30d);
  const old = staleDays(r.calculatedOn, now);
  const c = r.counts;
  const cell = (value: number | null, num?: number, den?: number, unit?: string, label?: string) => (
    <div className="text-sm tabular-nums"><span className={mini}>{label} :</span><span className="font-semibold text-slate-950 dark:text-slate-100">{pct(value)}</span>{num !== undefined && den !== undefined && den > 0 && <span className="block text-xs text-slate-600 dark:text-slate-400">{rateBasis(num, den, unit!)}</span>}</div>
  );
  return (
    <li className="px-4 py-3 hover:bg-slate-50/70 sm:px-5 dark:hover:bg-slate-800/40">
      <div className={`grid gap-x-4 gap-y-2 lg:items-center ${GRID}`}>
        <div className="min-w-0">
          <Link href={`/organizations/${r.organizationId}`} className={`text-sm font-semibold text-slate-950 hover:underline dark:text-slate-100 ${focus} rounded`}>{r.name}</Link>
          {r.status !== 'ACTIVE' && <span className="ml-2 text-xs text-slate-600 dark:text-slate-400">Suspendue</span>}
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {r.population !== null && r.measured !== null && <>{r.measured}/{r.population} personnes · </>}
            <span className={old ? 'font-semibold text-amber-800 dark:text-amber-300' : ''}>calculé le {r.calculatedOn ? fr(r.calculatedOn) : '—'}{old ? ` (il y a ${old} jours)` : ''}</span>
          </p>
        </div>
        <div className="text-sm tabular-nums"><span className={mini}>Risque :</span><span className="text-base font-semibold text-slate-950 dark:text-slate-100">{r.score ?? '—'}</span>{r.level && <span className="block text-xs text-slate-600 dark:text-slate-400">{LEVEL_TEXT[r.level] ?? r.level}</span>}</div>
        <div className={`text-sm font-semibold ${CHANGE_TONE[change.tone]}`}><span className={mini}>Évolution 30 j :</span>{change.text}</div>
        {cell(r.clickRate, c?.clicks, c?.exposures, 'msg', 'Clic')}
        {cell(r.reportRate, c?.reported, c?.exposures, 'msg', 'Signalement')}
        {cell(r.trainingRate, c?.trainingCompleted, c?.trainingAssigned, 'form.', 'Formations')}
      </div>
    </li>
  );
}

/**
 * "Rapport consolidé" — the human-risk posture of a SET of clients, on one scope. Three rules make the figures trustworthy:
 *  1. Rates are computed from the counts (Σ clicks / Σ messages), never by averaging the clients' percentages — a client of 400 people weighs 400 times one of 1.
 *  2. A client without a score is never "zero risk": it is masked, never calculated or insufficient, counted apart and listed apart.
 *  3. Each row says the date of ITS calculation (and when it is old): the portfolio mixes dates, and says so.
 * Nothing here recomputes a score: it reads what each client's own report says, hides what its confidentiality threshold hides, and never reconstructs it.
 */
function ReportPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { scope } = useScope();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: ReportSortKey; direction: 'asc' | 'desc' }>({ key: 'score', direction: 'desc' });
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);
  const [othersOpen, setOthersOpen] = useState(false);

  const body = apiScopeBody(scope);
  const { data, isLoading, isError, isFetching } = useQuery<ReportOverview>({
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
    onSuccess: (r) => { if (r.sent) toast.success('Résumé envoyé à votre adresse.'); else toast.error(r.reason === 'TOO_SOON' ? 'Un résumé vient d’être envoyé : patientez une minute.' : 'Le résumé n’a pas pu être remis (aucun serveur d’envoi configuré pour votre organisation actuelle).'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Envoi impossible'),
  });

  const now = useMemo(() => new Date(), []);
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const needle = norm(search.trim());
  const matching = useMemo(() => rows.filter((r) => !needle || norm(r.name).includes(needle)), [rows, needle]);
  const measured = useMemo(() => sortReportRows(matching.filter((r) => r.dataState === 'MEASURED'), sort.key, sort.direction), [matching, sort]);
  const others = useMemo(() => matching.filter((r) => r.dataState !== 'MEASURED'), [matching]);
  const s = data?.summary;
  const help = useMemo(() => accompaniments(rows), [rows]);
  const trends = useMemo(() => trendParts(rows), [rows]);
  const narrowed = Boolean(needle);
  const shown = measured.length + others.length;

  async function save(format: 'csv' | 'pdf') {
    setBusy(format);
    try {
      // What is downloaded is what is on screen: the filtered rows when a search is on, else the whole scope.
      const out = await downloadPortfolioReport(format, narrowed ? { ids: matching.map((r) => r.organizationId) } : body);
      toast.success(`Fichier ${format.toUpperCase()} téléchargé (${out.clients} client${out.clients > 1 ? 's' : ''}${out.excluded ? `, ${out.excluded} non repris` : ''}).`);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Téléchargement impossible'); } finally { setBusy(null); }
  }
  const headerSort = (key: ReportSortKey, first: 'asc' | 'desc') => setSort((p) => ({ key, direction: p.key === key ? (p.direction === 'desc' ? 'asc' : 'desc') : first }));
  const head = (key: ReportSortKey, label: string, first: 'asc' | 'desc' = 'desc') => {
    const active = sort.key === key;
    return (
      <span>
        <button type="button" onClick={() => headerSort(key, first)} aria-pressed={active} aria-label={`Trier par ${label.toLowerCase()}${active ? ` (tri ${sort.direction === 'asc' ? 'croissant' : 'décroissant'})` : ''}`} className={`inline-flex min-h-8 items-center gap-1 text-xs font-semibold hover:text-slate-950 dark:hover:text-slate-100 ${active ? 'text-slate-950 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'} ${focus} rounded`}>
          {label}{active && (sort.direction === 'asc' ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
        </button>
      </span>
    );
  };

  return (
    <PortfolioShell
      title="Rapport consolidé" shown={data ? data.rows.length : null}
      description="Le risque humain, les comportements face aux simulations et les formations de vos clients, sur un même périmètre."
      actions={(['csv', 'pdf'] as const).map((f) => (
        <button key={f} type="button" onClick={() => void save(f)} disabled={busy !== null || !data || shown === 0} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${focus}`}>
          {busy === f ? <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Download size={14} aria-hidden />}{f === 'csv' ? 'CSV' : 'PDF'}{narrowed ? ' (filtre)' : ''}
        </button>
      ))}
    >
      {isLoading ? <PageLoading />
        : isError || !data || !s ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">Le rapport n’a pas pu être chargé. Aucun chiffre n’est affiché plutôt qu’un chiffre incomplet.</div>
        : data.rows.length === 0 && data.excluded === 0 ? <EmptyState icon={BarChart3} title="Rien à consolider dans ce périmètre" description="Aucun client ouvert dont vous puissiez lire le risque." />
        : (
          <div className={`space-y-8 ${isFetching ? 'opacity-70 transition-opacity motion-reduce:transition-none' : ''}`}>
            <section aria-labelledby="coverage-title" className={`${panel} p-5`}>
              <h2 id="coverage-title" className="text-base font-semibold text-slate-950 dark:text-slate-100">{s.measured} client{s.measured > 1 ? 's' : ''} mesuré{s.measured > 1 ? 's' : ''} sur {s.clients}</h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Tous les chiffres ci-dessous ne portent que sur ces clients mesurés. Les autres ne sont pas « sans risque » : ils n’ont pas de chiffre exploitable.{data.excluded > 0 && ` ${data.excluded} autre${data.excluded > 1 ? 's' : ''} client${data.excluded > 1 ? 's' : ''} non repris : vos droits n’y donnent pas accès au risque.`}</p>
              <div className="mt-4"><PartsBar label="Clients du périmètre par état des données" parts={coverageParts(s)} /></div>
            </section>

            <section aria-labelledby="indicators-title" className="space-y-3">
              <h2 id="indicators-title" className="sr-only">Indicateurs</h2>
              <MetricStrip label="Indicateurs du portefeuille" items={[
                { key: 'risk', label: 'Risque humain (0–100)', value: s.medianScore === null ? '—' : s.medianScore, detail: s.averageScore === null ? 'Aucun client mesuré.' : `médiane · moyenne ${s.averageScore} · plus bas = mieux` },
                { key: 'click', label: 'Taux de clic (90 j)', value: s.totals.clickRate === null ? '—' : `${s.totals.clickRate} %`, detail: s.totals.clickRate === null ? 'aucun message à compter' : `${rateBasis(s.totals.clicks, s.totals.exposures, 'messages')} · plus bas = mieux` },
                { key: 'report', label: 'Signalement (90 j)', value: s.totals.reportRate === null ? '—' : `${s.totals.reportRate} %`, detail: s.totals.reportRate === null ? 'aucun message à compter' : `${rateBasis(s.totals.reported, s.totals.exposures, 'messages')} · plus haut = mieux` },
                { key: 'training', label: 'Formations terminées', value: s.totals.trainingRate === null ? '—' : `${s.totals.trainingRate} %`, detail: s.totals.trainingRate === null ? 'aucune formation à compter' : `${rateBasis(s.totals.trainingCompleted, s.totals.trainingAssigned, 'formations')} · plus haut = mieux` },
              ]} />
              <Note>Les taux additionnent les comptes de {s.totals.clients} client{s.totals.clients > 1 ? 's' : ''} puis divisent une seule fois : ce n’est pas la moyenne de leurs pourcentages. Le risque est donné par sa médiane (un client = une voix) et sa moyenne ; il n’est pas additif.</Note>
            </section>

            <section aria-labelledby="shape-title" className="grid gap-6 lg:grid-cols-2">
              <div className={`${panel} p-5`}>
                <h2 id="shape-title" className="text-base font-semibold text-slate-950 dark:text-slate-100">Où en sont les clients mesurés</h2>
                <p className="mb-3 mt-0.5 text-sm text-slate-600 dark:text-slate-400">Niveau de risque de chacun.</p>
                <PartsBar label="Clients mesurés par niveau de risque" parts={measuredLevelSegments(s)} empty="Aucun client mesuré : pas de répartition." />
              </div>
              <div className={`${panel} p-5`}>
                <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">Vers où ils vont (30 jours)</h2>
                <p className="mb-3 mt-0.5 text-sm text-slate-600 dark:text-slate-400">Évolution du risque de chacun.</p>
                <PartsBar label="Clients mesurés par évolution sur 30 jours" empty="Aucun client mesuré : pas de tendance." parts={[
                  { key: 'imp', label: 'En amélioration', count: trends.improving, tone: 'bg-emerald-500' }, { key: 'stable', label: 'Stables', count: trends.stable, tone: 'bg-slate-400' },
                  { key: 'det', label: 'En dégradation', count: trends.deteriorating, tone: 'bg-rose-500' }, { key: 'unk', label: 'Sans tendance mesurable', count: trends.unknown, tone: 'bg-slate-200 dark:bg-slate-600' },
                ]} />
              </div>
            </section>

            <section aria-labelledby="help-title">
              <h2 id="help-title" className="text-base font-semibold text-slate-950 dark:text-slate-100">À accompagner en priorité</h2>
              <p className="mb-3 mt-0.5 text-sm text-slate-600 dark:text-slate-400">Clients mesurés dont le risque est élevé ou se dégrade — pour décider avec qui échanger, pas pour les classer.</p>
              {help.total === 0 ? <p className={`${panel} px-5 py-4 text-sm text-slate-700 dark:text-slate-300`}>{s.measured === 0 ? 'Aucun client mesuré pour le moment : il n’y a rien à tirer de ce périmètre.' : 'Aucun client mesuré n’a un risque élevé ni ne se dégrade.'}</p> : (
                <div className={`${panel} overflow-hidden`}>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {help.items.map((h) => (
                      <li key={h.organizationId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3">
                        <Link href={`/organizations/${h.organizationId}`} className={`text-sm font-semibold text-slate-950 hover:underline dark:text-slate-100 ${focus} rounded`}>{h.name}</Link>
                        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">{h.reasons.map((reason) => <StateLabel key={reason} tone={reason.startsWith('Risque') ? 'bad' : 'warn'}>{reason}</StateLabel>)}</span>
                      </li>
                    ))}
                  </ul>
                  {help.total > help.items.length && <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">{help.total - help.items.length} autre{help.total - help.items.length > 1 ? 's' : ''} dans le tableau ci-dessous, triable par risque ou par évolution.</p>}
                </div>
              )}
            </section>

            <section aria-labelledby="table-title" className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="table-title" className="text-base font-semibold text-slate-950 dark:text-slate-100">Les chiffres de chaque client</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <SearchField id="report-search" label="Filtrer les clients du rapport" value={search} onChange={setSearch} placeholder="Filtrer par nom" />
                  <label className="sr-only" htmlFor="report-sort">Trier les clients mesurés</label>
                  <select id="report-sort" value={sort.key} onChange={(e) => { const o = SORTS.find((x) => x.key === e.target.value)!; setSort({ key: o.key, direction: o.first }); }} className={`${control} lg:hidden`}>{SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
                </div>
              </div>
              {narrowed && <Note>Les fichiers ne reprendront que ces {shown} client{shown > 1 ? 's' : ''}.</Note>}

              <div className={`${panel} overflow-hidden`}>
                <div className={`hidden gap-x-4 border-b border-slate-100 px-5 py-2.5 dark:border-slate-800 lg:grid ${GRID}`}>
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Client mesuré</span>
                  {head('score', 'Risque')}{head('change30d', 'Évolution 30 j')}{head('clickRate', 'Clic')}{head('reportRate', 'Signalement', 'asc')}{head('trainingRate', 'Formations', 'asc')}
                </div>
                {measured.length === 0 ? <p className="px-5 py-6 text-center text-sm text-slate-600 dark:text-slate-400">{needle ? 'Aucun client mesuré ne correspond à cette recherche.' : 'Aucun client mesuré dans ce périmètre.'}</p>
                  : <ul className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Clients mesurés">{measured.map((r) => <MeasuredRow key={r.organizationId} r={r} now={now} />)}</ul>}
                {others.length > 0 && (
                  <div className="border-t border-slate-200 dark:border-slate-800">
                    <button type="button" onClick={() => setOthersOpen((o) => !o)} aria-expanded={othersOpen} aria-controls="report-others" className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/50 ${focus} focus-visible:ring-inset`}>
                      <span>Sans chiffre exploitable <span className="font-normal text-slate-600 dark:text-slate-400">· {others.length} client{others.length > 1 ? 's' : ''}</span></span>
                      <ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${othersOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {othersOpen && (
                      <div id="report-others" className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                        {(['MASKED', 'INSUFFICIENT', 'NONE'] as DataState[]).map((st) => {
                          const list = others.filter((r) => r.dataState === st);
                          if (list.length === 0) return null;
                          return (
                            <div key={st} className="px-5 py-3">
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{DATA_STATE_TEXT[st].label} <span className="font-normal text-slate-600 dark:text-slate-400">· {list.length}</span></p>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{DATA_STATE_TEXT[st].hint}</p>
                              <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">{list.map((r) => <li key={r.organizationId} className="text-sm"><Link href={`/organizations/${r.organizationId}`} className={`font-medium text-slate-900 hover:underline dark:text-slate-100 ${focus} rounded`}>{r.name}</Link>{r.calculatedOn && <span className="text-xs text-slate-600 dark:text-slate-400"> · calculé le {fr(r.calculatedOn)}</span>}</li>)}</ul>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <Note>« — » : pas de chiffre. Un client masqué l’est parce que son groupe est plus petit que son seuil de confidentialité : il le reste dans les fichiers. Le fichier exige en plus le droit « Exporter les rapports » chez chaque client ; chaque export est inscrit dans l’historique du client.</Note>
            </section>
          </div>
        )}

      <section aria-labelledby="digest-title" className={`${panel} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="max-w-2xl">
            <h2 id="digest-title" className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-slate-100"><Mail size={16} aria-hidden />Résumé mensuel par e-mail</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">Le 1<sup>er</sup> de chaque mois, vers 8 h (heure de Paris), à <strong className="font-semibold text-slate-800 dark:text-slate-200">{user?.email ?? 'votre adresse'}</strong> : le score, les taux, les clients à traiter et le risque le plus élevé de l’ensemble de vos clients. Désactivé tant que vous ne l’activez pas.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
              <input type="checkbox" role="switch" checked={digest.data?.enabled ?? false} disabled={digest.isLoading || digestMutation.isPending} onChange={(e) => digestMutation.mutate(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
              {digest.data?.enabled ? 'Activé' : 'Désactivé'}
            </label>
            <button type="button" onClick={() => sendNow.mutate()} disabled={sendNow.isPending} className={`${rowLink} disabled:opacity-50`}>{sendNow.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}M’envoyer le résumé maintenant</button>
          </div>
        </div>
      </section>
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><ReportPage /></Suspense>;
}
