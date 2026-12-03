"use client";

import { Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAllClients } from '../../../lib/use-all-clients';
import { MAX_SELECTION, addIds, overLimit, removeIds, toggleId } from '../../../lib/portfolio-tools';
import { STATUS_LABEL } from '../../../lib/portfolio-view';
import { plural } from '../../../lib/invite-form';

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PAGE = 60;
const ghost = 'inline-flex min-h-9 items-center rounded-lg px-2.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none';

/**
 * The clients the invitations go to. Searched as you type, filtered by private tag when the clients have any, shown a screenful at a time. THE SELECTION BELONGS TO THE PERSON,
 * NOT TO THE LIST: searching, filtering or scrolling never changes it, and it is always said how many are chosen, how many of those are out of sight, and who. "Select" acts on
 * exactly the results you read the count of; "Clear" acts on the whole selection — the two are different buttons with different words, so neither happens by surprise.
 */
export function InviteClients({ selected, onChange }: { selected: Set<string>; onChange: (next: Set<string>) => void }) {
  const { data, isLoading, isError, refetch } = useAllClients();
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [listing, setListing] = useState(false);

  const clients = useMemo(() => data ?? [], [data]);
  const tags = useMemo(() => [...new Set(clients.flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })), [clients]);
  const results = useMemo(() => clients.filter((c) => (!search.trim() || norm(c.name).includes(norm(search))) && (!tag || c.tags.some((t) => norm(t) === norm(tag)))), [clients, search, tag]);
  const filtered = Boolean(search.trim() || tag);
  const shown = results.slice(0, limit);
  const resultIds = results.map((c) => c.id);
  const selectedHere = resultIds.filter((id) => selected.has(id)).length;
  const hidden = selected.size - selectedHere;
  const chosen = clients.filter((c) => selected.has(c.id));

  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-semibold text-slate-950 dark:text-slate-100">Clients concernés</legend>
      <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Chaque personne est invitée sur chacun des clients cochés, avec son propre lien.</p>

      {isLoading ? <p role="status" className="mt-3 text-sm text-slate-600 dark:text-slate-400">Chargement des clients…</p>
        : isError ? <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">Les clients n’ont pas pu être chargés. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>
        : clients.length === 0 ? <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">Vous n’avez encore aucun client où inviter.</p>
        : (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[12rem] flex-1">
                <label htmlFor="invite-client-search" className="sr-only">Rechercher un client</label>
                <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input id="invite-client-search" type="search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} placeholder="Rechercher un client" autoComplete="off" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
                {search && <button type="button" onClick={() => { setSearch(''); setLimit(PAGE); }} aria-label="Effacer la recherche" className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-800"><X size={14} aria-hidden /></button>}
              </div>
              {tags.length > 0 && (
                <select value={tag} onChange={(e) => { setTag(e.target.value); setLimit(PAGE); }} aria-label="Filtrer par étiquette" className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 sm:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <option value="">Toutes les étiquettes</option>
                  {tags.map((t) => <option key={t} value={t}>{`Étiquette « ${t} »`}</option>)}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <p aria-live="polite" className="text-[13px] text-slate-600 dark:text-slate-400">
                {filtered ? <>{plural(results.length, 'client correspond', 'clients correspondent')} sur {clients.length}{search.trim() ? <> à « {search.trim()} »</> : null}{tag ? <> · étiquette « {tag} »</> : null}</> : plural(clients.length, 'client', 'clients')}
              </p>
              <div className="flex flex-wrap items-center gap-1 text-violet-700 dark:text-violet-300">
                <button type="button" onClick={() => onChange(addIds(selected, resultIds))} disabled={results.length === 0 || selectedHere === results.length} className={`${ghost} hover:bg-violet-50 dark:hover:bg-violet-500/10`}>
                  {filtered ? (results.length === 1 ? 'Sélectionner le résultat' : `Sélectionner les ${results.length} résultats`) : `Tout sélectionner (${results.length})`}
                </button>
                {selected.size > 0 && <button type="button" onClick={() => onChange(new Set())} className={`${ghost} text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800`}>Tout désélectionner ({selected.size})</button>}
              </div>
            </div>

            {results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center dark:border-slate-700">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Aucun client ne correspond.</p>
                <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-400">{selected.size > 0 ? `Votre sélection de ${plural(selected.size, 'client', 'clients')} est conservée.` : 'Essayez un autre nom.'}</p>
                <button type="button" onClick={() => { setSearch(''); setTag(''); }} className={`${ghost} mt-2 text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10`}>Effacer la recherche</button>
              </div>
            ) : (
              <>
                <ul aria-label="Clients" className="max-h-72 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                  {shown.map((c) => {
                    const on = selected.has(c.id);
                    return (
                      <li key={c.id}>
                        <label className={`flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2 text-sm transition-colors has-[:focus-visible]:bg-violet-50 motion-reduce:transition-none dark:has-[:focus-visible]:bg-violet-500/10 ${on ? 'bg-violet-50/60 dark:bg-violet-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}>
                          <input type="checkbox" checked={on} onChange={() => onChange(toggleId(selected, c.id))} className="h-5 w-5 shrink-0 rounded border-slate-300 accent-violet-600 outline-none" />
                          <span className={`min-w-0 flex-1 truncate ${on ? 'font-semibold text-slate-950 dark:text-slate-100' : 'font-medium text-slate-900 dark:text-slate-100'}`} title={c.name}>{c.name}</span>
                          {c.status !== 'ACTIVE' && <span className="shrink-0 text-xs font-medium text-amber-800 dark:text-amber-300" title="L’invitation y sera refusée : réactivez d’abord ce client.">{STATUS_LABEL[c.status]}</span>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {results.length > shown.length && (
                  <div className="flex items-center justify-between gap-3 text-[13px] text-slate-600 dark:text-slate-400">
                    <span>{shown.length} affichés sur {results.length}</span>
                    <button type="button" onClick={() => setLimit((l) => l + PAGE)} className={`${ghost} text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10`}>Afficher {Math.min(PAGE, results.length - shown.length)} de plus</button>
                  </div>
                )}
              </>
            )}

            <div aria-live="polite" className="rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className={`text-sm font-semibold ${overLimit(selected.size) ? 'text-rose-700 dark:text-rose-300' : 'text-slate-950 dark:text-slate-100'}`}>
                  {selected.size === 0 ? 'Aucun client sélectionné' : plural(selected.size, 'client sélectionné', 'clients sélectionnés')}
                </p>
                {hidden > 0 && <p className="text-xs text-slate-600 dark:text-slate-400">dont {hidden} hors de cette recherche</p>}
              </div>
              {overLimit(selected.size) && <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-300">Au plus {MAX_SELECTION} clients à la fois : utilisez une étiquette ou plusieurs envois.</p>}
              {selected.size > 0 && (
                <>
                  <ul aria-label="Clients sélectionnés" className="mt-2 flex flex-wrap gap-1.5">
                    {(listing ? chosen : chosen.slice(0, 6)).map((c) => (
                      <li key={c.id} className="lx-panel-in inline-flex max-w-full items-center rounded-lg bg-white py-0.5 pl-2.5 pr-0.5 text-[13px] text-slate-900 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700" style={{ transformOrigin: 'left center' }}>
                        <span className="min-w-0 truncate">{c.name}</span>
                        <button type="button" onClick={() => onChange(removeIds(selected, [c.id]))} aria-label={`Retirer ${c.name}`} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-800"><X size={13} aria-hidden /></button>
                      </li>
                    ))}
                  </ul>
                  {chosen.length > 6 && <button type="button" onClick={() => setListing((v) => !v)} aria-expanded={listing} className={`${ghost} mt-1 -ml-2.5 text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10`}>{listing ? 'Réduire la liste' : `Voir les ${chosen.length - 6} autres`}</button>}
                </>
              )}
            </div>
          </div>
        )}
    </fieldset>
  );
}

/** The clients an invitation was started for from the Clients list: shown as a plain recap, not a picker (the choice was made there). */
export function FixedClients({ ids }: { ids: string[] }) {
  const { data } = useAllClients();
  const names = ids.map((id) => data?.find((c) => c.id === id)?.name).filter((n): n is string => Boolean(n));
  return (
    <div>
      <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">Clients concernés</p>
      <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{plural(ids.length, 'client choisi', 'clients choisis')} dans la liste. Pour en changer, fermez cette fenêtre et ajustez votre sélection.</p>
      {names.length > 0 && <ul aria-label="Clients choisis" className="mt-2 flex flex-wrap gap-1.5">{names.slice(0, 12).map((n) => <li key={n} className="max-w-full truncate rounded-lg bg-slate-100 px-2.5 py-1 text-[13px] text-slate-900 dark:bg-slate-800 dark:text-slate-100">{n}</li>)}{names.length > 12 && <li className="px-1 py-1 text-[13px] text-slate-600 dark:text-slate-400">+ {names.length - 12} autres</li>}</ul>}
    </div>
  );
}
