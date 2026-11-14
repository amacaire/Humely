"use client";

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, GitCompareArrows, Plus, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isSmtpNotConfigured } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { DeleteCampaignDialog } from '../../../components/campaign-wizard/DeleteCampaignDialog';
import { NewCampaignDialog, type CampaignSaved, type NewCampaignPreset } from '../../../components/campaign-wizard/NewCampaignDialog';
import { CampaignRow, ROW_GRID } from '../../../components/campaigns/CampaignRow';
import { ConfirmActionDialog } from '../../../components/campaigns/ConfirmActionDialog';
import { FILTERS, SORTS, STATUS_LABEL, inFilter, sortCampaigns, summarize, type Campaign, type FilterId, type SortId } from '../../../components/campaigns/campaign-utils';

const PAGE = 20;
type Pending = { kind: 'launch' | 'cancel' | 'delete'; campaign: Campaign } | null;

function useCampaignAction(path: string, onSuccess: () => void, onError: (cause: unknown) => void) {
  return useMutation({ mutationFn: (id: string) => apiFetch(`/campaigns/${id}/${path}`, { method: 'POST' }), onSuccess, onError });
}

export default function CampaignsPage() {
  const { hasPermission } = useAuth();
  const can = { create: hasPermission('campaigns.create'), launch: hasPermission('campaigns.launch'), edit: hasPermission('campaigns.edit'), delete: hasPermission('campaigns.delete'), compare: hasPermission('reports.view') };
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const exitCompareMode = () => { setCompareMode(false); setCompareIds([]); };
  const toggleCompareId = (id: string) => setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= 8 ? ids : [...ids, id]));
  // Explicit only once the person picks a tab themselves — until then the view below (defaultFilter)
  // decides, so the page always opens on whichever of "En cours"/"Brouillons"/"Toutes" is actually useful
  // right now, instead of always landing on En cours even when every campaign is a draft.
  const [filterOverride, setFilterOverride] = useState<FilterId | null>(null);
  const [sort, setSort] = useState<SortId>('recent');
  const [limit, setLimit] = useState(PAGE);
  const [pending, setPending] = useState<Pending>(null);

  // The old /campaigns/new full page redirects here with ?create=1[&template=&name=&landing=&group=]
  // (bookmarks, external links, "use this template"/"launch for this group" actions). Read via
  // useSearchParams() — NOT a lazy useState(() => window.location.search) — because Next's client-side
  // router can serve this route from its router cache (reusing an already-mounted render from an earlier
  // visit to plain /campaigns) without re-running mount-time initializers; useSearchParams() is the one
  // API that's actually reactive to the router's current navigation, so the dialog opens reliably however
  // the person arrived here. The ref guard still makes this apply (and strip the URL) exactly once, so
  // refreshing or sharing the link afterwards never re-opens the dialog or re-applies a stale preset.
  const searchParams = useSearchParams();
  const appliedPreset = useRef(false);
  const [preset, setPreset] = useState<NewCampaignPreset | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  // The draft being edited (the same dialog as creation, prefilled); null = creating.
  const [editId, setEditId] = useState<string | null>(null);
  // The preset (a template/group arriving from a link) belongs to that one opening: a later "Nouvelle campagne" must start empty.
  const closeDialog = () => { setNewOpen(false); setEditId(null); setPreset(null); };
  useEffect(() => {
    if (appliedPreset.current || searchParams.get('create') !== '1') return;
    appliedPreset.current = true;
    const group = searchParams.get('group');
    setPreset({
      scenarioId: searchParams.get('template') ?? undefined,
      scenarioName: searchParams.get('name') ?? undefined,
      landingId: searchParams.get('landing') ?? undefined,
      groupId: group && /^[0-9a-f-]{36}$/i.test(group) ? group : undefined,
    });
    setNewOpen(true);
    const params = new URLSearchParams(window.location.search);
    for (const key of ['create', 'template', 'name', 'landing', 'group']) params.delete(key);
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, [searchParams]);

  const { data: campaigns = [], isLoading, isError, refetch } = useQuery<Campaign[]>({ queryKey: ['campaigns'], queryFn: () => apiFetch<Campaign[]>('/campaigns') });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['campaigns'] });
  const fail = (fallback: string) => (cause: unknown) => {
    setPending(null);
    toast.error(cause instanceof Error ? cause.message : fallback, isSmtpNotConfigured(cause) ? { label: 'Configurer le SMTP', href: '/settings/smtp' } : undefined);
  };
  // After a create / edit / create-and-launch: refetch the list AND move to the tab where that campaign now lives, with no search
  // in the way — otherwise a new draft saved while "En cours" is selected would be saved but invisible until the filter is changed.
  const onSaved = (saved: CampaignSaved) => {
    void refresh();
    setSearch('');
    setLimit(PAGE);
    setFilterOverride(saved.outcome === 'launched' ? 'ACTIVE' : saved.outcome === 'scheduled' ? 'SCHEDULED' : 'DRAFT');
  };
  const done = (message: string) => () => { setPending(null); toast.success(message); void refresh(); };

  const launch = useCampaignAction('launch', done('Campagne lancée : les e-mails partent.'), fail('Lancement impossible'));
  const pause = useCampaignAction('pause', done('Campagne mise en pause.'), fail('Action impossible'));
  const resume = useCampaignAction('resume', done('Campagne relancée.'), fail('Action impossible'));
  const cancel = useCampaignAction('cancel', done('Campagne annulée.'), fail('Action impossible'));
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch<{ name: string }>(`/campaigns/${id}`, { method: 'DELETE' }),
    onSuccess: (r) => { setPending(null); toast.success(`Campagne « ${r.name} » supprimée.`); void refresh(); },
    onError: fail('Suppression impossible'),
  });
  const duplicate = useMutation({
    mutationFn: (id: string) => apiFetch<{ id: string; name: string }>(`/campaigns/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      toast.success(`Campagne « ${created.name} » créée — même destinataires, prête à ajuster puis relancer.`);
      void refresh();
      router.push(`/campaigns/${created.id}`);
    },
    onError: fail('Duplication impossible'),
  });
  const busy = launch.isPending || pause.isPending || resume.isPending || cancel.isPending || remove.isPending || duplicate.isPending;

  const summary = useMemo(() => summarize(campaigns), [campaigns]);
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, campaigns.filter((c) => inFilter(c, f.id)).length])) as Record<FilterId, number>, [campaigns]);
  // En cours if there's anything to watch right now; otherwise Brouillons if there's something left to finish
  // writing; otherwise Toutes — never En cours just because it's the "usual" tab when it would show nothing.
  const defaultFilter: FilterId = counts.ACTIVE > 0 ? 'ACTIVE' : counts.DRAFT > 0 ? 'DRAFT' : 'ALL';
  const effectiveFilter = filterOverride ?? defaultFilter;
  const setFilter = (id: FilterId) => setFilterOverride(id);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sortCampaigns(campaigns.filter((c) => inFilter(c, effectiveFilter) && (!term || c.name.toLowerCase().includes(term))), sort);
  }, [campaigns, effectiveFilter, search, sort]);
  const shown = visible.slice(0, limit);
  const filtersActive = effectiveFilter !== 'ALL' || search.trim() !== '';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Campagnes</h2>
          {/* The page manages campaigns; the period's consolidated results (measured campaigns only) are the dashboard's and the
              reports' — not recomputed here with another definition. */}
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">Préparez, lancez et suivez vos simulations. Les résultats consolidés sont dans le <Link href="/dashboard" className="font-medium text-violet-700 hover:underline dark:text-violet-400">tableau de bord</Link>.</p>
        </div>
        {/* One primary action; with no campaign yet, the empty state below carries it (and "start from a template"). */}
        {can.create && campaigns.length > 0 && (
          <button type="button" data-tour="camp-create" onClick={() => setNewOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500"><Plus size={17} aria-hidden />Nouvelle campagne</button>
        )}
      </header>

      {compareMode && (
        <div role="status" className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900 dark:border-violet-500/30 dark:bg-violet-950/60 dark:text-violet-100">
          <GitCompareArrows size={16} aria-hidden className="shrink-0" />
          <span className="font-semibold">{compareIds.length === 0 ? 'Sélectionnez au moins 2 campagnes à comparer' : `${compareIds.length} campagne${compareIds.length > 1 ? 's' : ''} sélectionnée${compareIds.length > 1 ? 's' : ''}${compareIds.length >= 8 ? ' (maximum)' : ''}`}</span>
          <button
            type="button"
            disabled={compareIds.length < 2}
            onClick={() => router.push(`/campaigns/compare?ids=${compareIds.join(',')}`)}
            className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Comparer{compareIds.length >= 2 ? ` (${compareIds.length})` : ''}
          </button>
          <button type="button" onClick={exitCompareMode} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:text-violet-200 dark:hover:bg-violet-500/20"><X size={14} aria-hidden />Annuler</button>
        </div>
      )}

      {campaigns.length > 0 && (
        <>
          {(summary.failed > 0 || summary.paused > 0) && (
            <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle size={16} aria-hidden className="shrink-0" />
              {summary.failed > 0 && <button type="button" onClick={() => setFilter('STOPPED')} className="font-semibold underline-offset-2 hover:underline">{summary.failed} campagne{summary.failed > 1 ? 's' : ''} en échec</button>}
              {summary.paused > 0 && <button type="button" onClick={() => setFilter('PAUSED')} className="font-semibold underline-offset-2 hover:underline">{summary.paused} campagne{summary.paused > 1 ? 's' : ''} en pause</button>}
            </div>
          )}
        </>
      )}

      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]" aria-label="Liste des campagnes">
        {campaigns.length > 0 && (
          <div className="space-y-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 md:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search size={15} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <label htmlFor="campaign-search" className="sr-only">Rechercher une campagne</label>
                <input id="campaign-search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} placeholder="Rechercher une campagne…" className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800 pl-9 pr-3 text-sm outline-none focus:border-violet-300 focus:bg-white dark:focus:bg-slate-900" />
              </div>
              <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
                <label htmlFor="campaign-sort" className="sr-only text-xs font-medium text-slate-500 sm:not-sr-only dark:text-slate-400">Trier par</label>
                <select id="campaign-sort" value={sort} onChange={(e) => setSort(e.target.value as SortId)} className="h-10 min-w-0 flex-1 rounded-xl sm:flex-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                {/* Comparing acts on the list: it lives with the list's tools. */}
                {can.compare && summary.sent > 0 && !compareMode && (
                  <button type="button" onClick={() => setCompareMode(true)} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"><GitCompareArrows size={14} aria-hidden />Comparer</button>
                )}
              </div>
            </div>
            <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap gap-1.5">
              {FILTERS.filter((f) => f.id === 'ALL' || f.id === 'ACTIVE' || counts[f.id] > 0 || effectiveFilter === f.id).map((f) => (
                <button key={f.id} type="button" aria-pressed={effectiveFilter === f.id} onClick={() => { setFilter(f.id); setLimit(PAGE); }} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${effectiveFilter === f.id ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  {f.label} <span className={effectiveFilter === f.id ? 'text-slate-300 dark:text-violet-200' : 'text-slate-500 dark:text-slate-500'}>{counts[f.id]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {isLoading && <div role="status" className="space-y-3 p-6" aria-label="Chargement">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}</div>}
        {isError && (
          <div role="alert" className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Impossible de charger les campagnes.</p>
            <button type="button" onClick={() => void refetch()} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><RotateCcw size={14} aria-hidden />Réessayer</button>
          </div>
        )}

        {!isLoading && !isError && campaigns.length === 0 && (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">Lancez votre première simulation</p>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-slate-500 dark:text-slate-400">Choisissez un scénario, sélectionnez vos équipes, puis suivez qui clique et qui signale.</p>
            {can.create && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" data-tour="camp-create" onClick={() => setNewOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={16} aria-hidden />Créer une campagne</button>
                <Link href="/campaigns/library" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Partir d’un modèle</Link>
              </div>
            )}
          </div>
        )}

        {!isLoading && !isError && campaigns.length > 0 && visible.length === 0 && (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{effectiveFilter === 'ACTIVE' && !search.trim() ? 'Aucune campagne en cours.' : 'Aucune campagne ne correspond.'}</p>
            {effectiveFilter === 'ACTIVE' && !search.trim() && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Les campagnes en cours d’envoi apparaissent ici. Vos brouillons, campagnes planifiées et terminées sont dans les autres onglets.</p>}
            {effectiveFilter === 'ACTIVE' && !search.trim() && <button type="button" onClick={() => setFilter('ALL')} className="mt-3 min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Voir toutes les campagnes</button>}
            {filtersActive && !(effectiveFilter === 'ACTIVE' && !search.trim()) && <button type="button" onClick={() => { setFilter('ALL'); setSearch(''); }} className="mt-3 min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Réinitialiser les filtres</button>}
          </div>
        )}

        {shown.length > 0 && (
          <>
            <div aria-hidden className={`hidden gap-x-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/60 px-6 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 lg:grid ${ROW_GRID}`}>
              <span>Campagne</span><span>Statut</span><span>Destinataires</span><span>Ont cliqué</span><span>Ont signalé</span><span className="text-right">Actions</span>
            </div>
            <ul>
              {shown.map((c) => (
                <CampaignRow key={c.id} campaign={c} can={can} busy={busy} onLaunch={() => setPending({ kind: 'launch', campaign: c })} onPause={() => pause.mutate(c.id)} onResume={() => resume.mutate(c.id)} onCancel={() => setPending({ kind: 'cancel', campaign: c })} onDelete={() => setPending({ kind: 'delete', campaign: c })} onDuplicate={() => duplicate.mutate(c.id)} onEdit={() => setEditId(c.id)} compareMode={compareMode} compareSelected={compareIds.includes(c.id)} onToggleCompare={() => toggleCompareId(c.id)} />
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-5 py-3 text-xs text-slate-500 dark:text-slate-400 md:px-6">
              <span aria-live="polite">{shown.length} sur {visible.length} campagne{visible.length > 1 ? 's' : ''}</span>
              {visible.length > shown.length && <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="min-h-9 rounded-lg px-3 font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-500/10">Afficher plus</button>}
            </div>
          </>
        )}
      </section>

      {pending?.kind === 'launch' && (
        <ConfirmActionDialog
          title="Lancer cette campagne ?"
          description="Les e-mails de simulation partent dès la confirmation."
          subject={pending.campaign.name}
          stats={[{ label: 'Destinataires', value: String(pending.campaign.recipientCount) }, { label: 'Statut actuel', value: STATUS_LABEL[pending.campaign.status] }]}
          notice="Les envois ne peuvent pas être rappelés une fois partis."
          confirmLabel="Lancer maintenant" pending={launch.isPending} onCancel={() => setPending(null)} onConfirm={() => launch.mutate(pending.campaign.id)}
        />
      )}
      {pending?.kind === 'cancel' && (
        <ConfirmActionDialog tone="danger" title="Annuler cette campagne ?" description={`« ${pending.campaign.name} » sera arrêtée : plus aucun e-mail ne partira.`} details={['Les résultats déjà collectés sont conservés.', 'Cette action ne peut pas être défaite.']} confirmLabel="Annuler la campagne" pending={cancel.isPending} onCancel={() => setPending(null)} onConfirm={() => cancel.mutate(pending.campaign.id)} />
      )}
      {pending?.kind === 'delete' && (
        <DeleteCampaignDialog campaign={{ name: pending.campaign.name, status: pending.campaign.status, recipientCount: pending.campaign.recipientCount, metrics: pending.campaign.metrics }} pending={remove.isPending} onCancel={() => setPending(null)} onConfirm={() => remove.mutate(pending.campaign.id)} />
      )}
      {(newOpen || editId) && <NewCampaignDialog key={editId ?? 'new'} open onClose={closeDialog} preset={editId ? undefined : preset ?? undefined} campaignId={editId ?? undefined} onSaved={onSaved} />}
    </div>
  );
}
