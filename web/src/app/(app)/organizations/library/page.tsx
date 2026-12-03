"use client";

import { Suspense, useMemo, useState } from 'react';
import { BookCopy } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { itemKey, itemPresence, LIBRARY_TYPE_PLURAL, LIBRARY_ORDER, pushLineText, type BulkResult, type BulkRun, type DistributionResponse, type LibraryItem, type LibraryResponse, type LibraryType, type PushLine } from '../../../../lib/portfolio-tools';
import { useAllClients } from '../../../../lib/use-all-clients';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { BulkRunPanel } from '../../../../components/portfolio/BulkRunPanel';
import { useRefreshPortfolio } from '../../../../components/portfolio/BulkPanels';
import { ClientPicker } from '../../../../components/portfolio/ClientPicker';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { Note, SearchField, StateLabel, ViewSwitch, control, focus, panel } from '../../../../components/portfolio/kit';
import { apiScopeParams, isAll, scopeLabel } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';


/** Choose the clients, preview what each would receive (and what it would refuse), then push. A copy is the client's own from the first instant. */
function PushPanel({ open, onClose, sourceId, items }: { open: boolean; onClose: () => void; sourceId: string; items: LibraryItem[] }) {
  const refresh = useRefreshPortfolio();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const ids = useMemo(() => [...picked], [picked]);
  const hasCourse = items.some((i) => i.type === 'COURSE');
  return (
    <BulkRunPanel
      open={open} onClose={onClose}
      title={`Pousser ${items.length} élément${items.length > 1 ? 's' : ''} vers des clients`}
      description="Chaque client reçoit sa propre copie, indépendante de la vôtre : la modifier ne change rien chez les autres, ni chez vous."
      ready={ids.length > 0 && ids.length <= 200} formKey={JSON.stringify([sourceId, items.map(itemKey), ids])}
      run={(dryRun) => apiFetch<BulkRun>('/portfolio/library/push', { method: 'POST', body: JSON.stringify({ sourceOrganizationId: sourceId, items: items.map((i) => ({ type: i.type, id: i.id })), organizationIds: ids, dryRun }) })}
      applyLabel={`Pousser vers ${ids.length} client${ids.length > 1 ? 's' : ''}`}
      renderDetail={(r: BulkResult) => {
        const lines = ((r.detail?.items as PushLine[] | undefined) ?? []);
        const dropped = ((r.detail?.dropped as string[] | undefined) ?? []);
        return (lines.length > 0 || dropped.length > 0) ? (
          <ul className="mt-1.5 space-y-0.5 border-l-2 border-slate-200 pl-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">
            {lines.map((l, i) => <li key={`${l.type}-${i}`}>{pushLineText(l)}</li>)}
            {dropped.length > 0 && <li>Liens retirés, car non poussés avec : {dropped.join(', ')}.</li>}
          </ul>
        ) : null;
      }}
      onApplied={refresh}
      helper={
        <div className="space-y-3">
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-600 dark:text-slate-400">
          <li>Un élément déjà poussé à un client n’est pas recopié : sa copie, peut-être modifiée, n’est jamais écrasée.</li>
          <li>Un lien vers un contenu Humely reste ; un lien vers un contenu poussé en même temps pointe vers sa copie chez le client ; tout autre lien est retiré.</li>
          {hasCourse && <li>Une formation arrive en <strong>brouillon</strong> : le client la relit et la publie. Ses images sont copiées dans son propre dossier.</li>}
        </ul>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Ce qui sera poussé</p>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-700 dark:text-slate-300">{items.map((i) => <li key={itemKey(i)}><span className="text-slate-600 dark:text-slate-400">{LIBRARY_TYPE_PLURAL[i.type].replace(/s$/, '')} · </span>{i.name}</li>)}</ul>
        </div>
        <ClientPicker selected={picked} onChange={setPicked} label="Clients destinataires" exclude={[sourceId]} />
      </div>
    </BulkRunPanel>
  );
}

/** Where a copy of one item already is, among the clients of the scope — a disclosure, so a long list does not push the next item away. */
function Presence({ presence, loading, failed, all }: { presence: ReturnType<typeof itemPresence>; loading: boolean; failed: boolean; all: boolean }) {
  if (failed) return <p className="text-xs text-slate-600 dark:text-slate-400">Répartition indisponible pour le moment.</p>;
  if (loading || !presence) return <p className="text-xs text-slate-600 dark:text-slate-400" aria-hidden>…</p>;
  if (presence.total === 0) return <p className="text-xs text-slate-600 dark:text-slate-400">{all ? 'Aucun autre client.' : 'Aucun client dans ce périmètre.'}</p>;
  const noRight = presence.missing.filter((c) => !c.canCreate);
  return (
    <details className="text-xs text-slate-700 dark:text-slate-300">
      <summary className={`cursor-pointer select-none rounded font-semibold ${focus}`}>{presence.present.length === 0 ? 'Pas encore poussé' : `Chez ${presence.present.length} client${presence.present.length > 1 ? 's' : ''} sur ${presence.total}`}</summary>
      <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
        <div><p className="font-semibold text-emerald-800 dark:text-emerald-300">Copie poussée ({presence.present.length})</p><p className="break-words">{presence.present.length ? presence.present.map((c) => c.name).join(', ') : '—'}</p></div>
        <div><p className="font-semibold text-slate-800 dark:text-slate-200">Pas encore ({presence.missing.length})</p><p className="break-words">{presence.missing.length ? presence.missing.map((c) => c.name).join(', ') : '—'}</p>{noRight.length > 0 && <p className="mt-1 text-slate-600 dark:text-slate-400">Dont {noRight.length} où vous n’avez pas le droit d’en créer : {noRight.map((c) => c.name).join(', ')}.</p>}</div>
      </div>
    </details>
  );
}

/** What to do about an item that cannot be pushed yet — the reason, then the step, in the organisation that owns it. */
const FIX: Record<LibraryType, string> = {
  COURSE: 'Dans l’organisation source, ouvrez la formation et publiez-la, puis revenez ici.',
  SCENARIO: 'Dans l’organisation source, publiez une version du scénario, puis revenez ici.',
  EMAIL_TEMPLATE: 'Dans l’organisation source, activez le modèle, puis revenez ici.',
  PAGE_TEMPLATE: 'Dans l’organisation source, activez la page, puis revenez ici.',
};
type StateFilter = '' | 'READY' | 'UNPUBLISHED' | 'PUSHED' | 'NOT_PUSHED';
const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const GRID = 'lg:grid-cols-[1.75rem_minmax(0,2.2fr)_minmax(0,2fr)_minmax(0,1.8fr)]';

/**
 * "Bibliothèque" — content written once, in one of YOUR organisations (the source), and pushed by copy to many clients. The source is any organisation where the person may read that
 * kind of content; the destination's own rules decide, per client, whether it receives it. Pushing is always previewed first (what each client would receive, and what it would refuse),
 * and a copy never overwrites what a client already has: it is the client's own from the first instant.
 */
function LibraryPage() {
  const { user } = useAuth();
  const { scope } = useScope();
  const clients = useAllClients();
  const sources = useMemo(() => (clients.data ?? []).filter((c) => c.role === 'OWNER' || c.role === 'ADMIN'), [clients.data]);
  // The organisation the person is in when it can be a source, else the first one — derived, so a choice only has to be stored once it is made.
  const [chosenSource, setChosenSource] = useState('');
  const sourceId = sources.some((s) => s.id === chosenSource) ? chosenSource : (sources.find((s) => s.id === user?.tenantId)?.id ?? sources[0]?.id ?? '');
  // A selection belongs to the source it was made in: another source starts from nothing.
  const [selection, setSelection] = useState<{ source: string; keys: Set<string> }>({ source: '', keys: new Set() });
  const selected = selection.source === sourceId ? selection.keys : new Set<string>();
  const [pushing, setPushing] = useState(false);
  const [type, setType] = useState<LibraryType | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [state, setState] = useState<StateFilter>('');

  const { data, isLoading, isError, refetch } = useQuery<LibraryResponse>({ queryKey: ['portfolio-library', sourceId], enabled: Boolean(sourceId), queryFn: () => apiFetch(`/portfolio/library?sourceOrganizationId=${sourceId}`) });
  // Where each item already went, among the clients of the scope. Its own request: the list above must not wait for it, and its failure must not hide the list.
  const scopeQuery = new URLSearchParams(apiScopeParams(scope)).toString();
  const distribution = useQuery<DistributionResponse>({
    queryKey: ['portfolio-library-distribution', sourceId, scopeQuery], enabled: Boolean(sourceId) && Boolean(data),
    queryFn: () => apiFetch(`/portfolio/library/distribution?sourceOrganizationId=${sourceId}${scopeQuery ? `&${scopeQuery}` : ''}`),
  });
  const items = useMemo(() => data?.items ?? [], [data]);
  const categories = useMemo(() => [...new Set(items.map((i) => i.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })), [items]);
  const countOf = (t: LibraryType) => items.filter((i) => i.type === t).length;
  const needle = norm(search.trim());
  const visible = useMemo(() => items.filter((i) => (type === 'ALL' || i.type === type) && (!category || i.category === category) && (!needle || norm(i.name).includes(needle))
    && (state === '' || (state === 'READY' && i.available) || (state === 'UNPUBLISHED' && !i.available) || (state === 'PUSHED' && i.pushedTo > 0) || (state === 'NOT_PUSHED' && i.pushedTo === 0))), [items, type, category, needle, state]);
  const groups = useMemo(() => LIBRARY_ORDER.map((t) => ({ type: t, items: visible.filter((i) => i.type === t) })).filter((g) => g.items.length > 0), [visible]);
  const chosen = items.filter((i) => selected.has(itemKey(i)));
  const readyVisible = visible.filter((i) => i.available);
  const allReadyChosen = readyVisible.length > 0 && readyVisible.every((i) => selected.has(itemKey(i)));
  const setKeys = (keys: Set<string>) => setSelection({ source: sourceId, keys });
  const toggle = (item: LibraryItem) => { const next = new Set(selected); const k = itemKey(item); if (next.has(k)) next.delete(k); else next.add(k); setKeys(next); };
  const toggleAll = () => { const next = new Set(selected); for (const i of readyVisible) { if (allReadyChosen) next.delete(itemKey(i)); else next.add(itemKey(i)); } setKeys(next); };
  const sourceName = data?.source.name ?? sources.find((s) => s.id === sourceId)?.name ?? '';
  const unreadable = (data?.types ?? []).filter((t) => !t.readable);
  const notReady = items.filter((i) => !i.available).length;
  const filtered = type !== 'ALL' || Boolean(category) || Boolean(needle) || state !== '';

  return (
    <PortfolioShell
      title="Bibliothèque du cabinet"
      description="Créez un scénario, un modèle d’e-mail, une page ou une formation une fois, puis poussez-en une copie chez vos clients. Chaque client reçoit sa propre copie : jamais de partage en direct."
    >
      <div className={`${panel} flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4`}>
        <div className="min-w-0 flex-1 basis-72">
          <label htmlFor="library-source" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Contenus de l’organisation</label>
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">C’est d’ici que partent les copies : l’organisation où vous avez écrit le contenu, par exemple celle de votre cabinet. Seules celles dont vous êtes propriétaire ou administrateur sont proposées.</p>
        </div>
        {sources.length === 1 ? <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{sources[0].name}</p> : (
          <select id="library-source" value={sourceId} onChange={(e) => { setChosenSource(e.target.value); setType('ALL'); setCategory(''); setState(''); setSearch(''); }} disabled={sources.length === 0} className={`${control} w-full max-w-sm sm:w-auto`}>
            {sources.length === 0 && <option value="">Aucune organisation disponible</option>}
            {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>

      {clients.isLoading || (sourceId && isLoading) ? <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Chargement de la bibliothèque…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">La bibliothèque n’a pas pu être chargée. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></div>
        : sources.length === 0 ? <EmptyState icon={BookCopy} title="Aucune organisation source" description="Il faut être propriétaire ou administrateur d’au moins une organisation pour y tenir une bibliothèque." />
        : !data || items.length === 0 ? <EmptyState icon={BookCopy} title="Rien à pousser pour l’instant" description={`Aucun scénario, modèle d’e-mail, page ou formation propre à « ${sourceName || 'cette organisation'} » (ou vos droits n’y donnent pas accès). Créez-en dans cette organisation : ils apparaîtront ici.`} />
        : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <ViewSwitch<LibraryType | 'ALL'> label="Type de contenu" value={type} onChange={setType} options={[{ value: 'ALL', label: 'Tout', count: items.length }, ...LIBRARY_ORDER.filter((t) => countOf(t) > 0).map((t) => ({ value: t, label: LIBRARY_TYPE_PLURAL[t], count: countOf(t) }))]} />
              <SearchField id="library-search" label="Rechercher un contenu" value={search} onChange={setSearch} placeholder="Rechercher un contenu" />
              {categories.length > 1 && <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filtrer par catégorie" className={control}><option value="">Toutes les catégories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>}
              <select value={state} onChange={(e) => setState(e.target.value as StateFilter)} aria-label="Filtrer par état" className={control}>
                <option value="">Tous les états</option><option value="READY">Prêts à pousser</option><option value="UNPUBLISHED">À publier d’abord{notReady > 0 ? ` (${notReady})` : ''}</option><option value="PUSHED">Déjà poussés</option><option value="NOT_PUSHED">Jamais poussés</option>
              </select>
              {filtered && <button type="button" onClick={() => { setType('ALL'); setCategory(''); setSearch(''); setState(''); }} className={`inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focus}`}>Réinitialiser</button>}
            </div>
            {unreadable.length > 0 && <Note>Vous ne pouvez pas lire {unreadable.map((t) => t.label.toLowerCase() + 's').join(', ')} dans « {sourceName} » : ils n’apparaissent pas ici.</Note>}

            {visible.length === 0 ? <EmptyState icon={BookCopy} title="Aucun contenu ne correspond" description="Modifiez la recherche ou les filtres." /> : (
              <div className="space-y-6">
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                  <input type="checkbox" checked={allReadyChosen} disabled={readyVisible.length === 0} onChange={toggleAll} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
                  Tout sélectionner ({readyVisible.length} prêt{readyVisible.length > 1 ? 's' : ''} à pousser{visible.length > readyVisible.length ? `, ${visible.length - readyVisible.length} à publier d’abord` : ''})
                </label>
                {groups.map((g) => (
                  <section key={g.type} aria-labelledby={`lib-${g.type}`}>
                    <h2 id={`lib-${g.type}`} className="mb-2 text-sm font-semibold text-slate-950 dark:text-slate-100">{LIBRARY_TYPE_PLURAL[g.type]} <span className="font-normal text-slate-600 dark:text-slate-400">· {g.items.length}</span></h2>
                    <div className={`${panel} overflow-hidden`}>
                      <div aria-hidden className={`hidden gap-x-4 border-b border-slate-100 px-5 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-400 lg:grid ${GRID}`}><span /><span>Contenu</span><span>Publication</span><span>Déploiement chez vos clients</span></div>
                      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                        {g.items.map((item) => {
                          const key = itemKey(item);
                          return (
                            <li key={key} className={`px-4 py-3 sm:px-5 ${item.available ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40' : ''}`}>
                              <div className={`grid items-start gap-x-4 gap-y-2 ${GRID}`}>
                                <input type="checkbox" id={`pick-${key}`} checked={selected.has(key)} disabled={!item.available} onChange={() => toggle(item)} aria-label={`Sélectionner ${item.name}`} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600 disabled:opacity-40" />
                                <div className="min-w-0">
                                  <label htmlFor={`pick-${key}`} className={`block break-words text-sm font-semibold text-slate-950 dark:text-slate-100 ${item.available ? 'cursor-pointer' : 'cursor-default'}`}>{item.name}</label>
                                  <p className="text-xs text-slate-600 dark:text-slate-400">{item.category}</p>
                                </div>
                                <div className="pl-8 lg:pl-0">
                                  {item.available ? <StateLabel tone="good">Prêt à pousser</StateLabel> : <StateLabel tone="warn">À publier d’abord</StateLabel>}
                                  {!item.available && <p className="mt-1 max-w-xs text-xs leading-5 text-slate-700 dark:text-slate-300">{item.reason} {FIX[item.type]}</p>}
                                </div>
                                <div className="pl-8 lg:pl-0">
                                  {item.available ? <Presence presence={itemPresence(item, distribution.data)} loading={distribution.isLoading} failed={distribution.isError} all={isAll(scope)} /> : <p className="text-xs text-slate-600 dark:text-slate-400">—</p>}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </section>
                ))}
              </div>
            )}

            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
              <span className="text-sm text-slate-700 dark:text-slate-300" aria-live="polite">{chosen.length === 0 ? 'Cochez ce que vous voulez pousser.' : `${chosen.length} élément${chosen.length > 1 ? 's' : ''} choisi${chosen.length > 1 ? 's' : ''} dans « ${sourceName} ». Vous choisirez les clients et verrez le résultat avant de confirmer.`}</span>
              <button type="button" disabled={chosen.length === 0} onClick={() => setPushing(true)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`}>Pousser vers des clients…</button>
            </div>
            <Note>« Chez N clients » compte les copies poussées d’ici vers les clients du périmètre ({scopeLabel(scope, null).toLowerCase()}) ; cela ne dit rien de ce qu’un client a modifié ou supprimé ensuite. Un contenu déjà poussé à un client n’est jamais recopié : sa copie n’est pas écrasée.</Note>
          </>
        )}
      {pushing && <PushPanel open onClose={() => { setPushing(false); void refetch(); void distribution.refetch(); }} sourceId={sourceId} items={chosen} />}
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><LibraryPage /></Suspense>;
}
