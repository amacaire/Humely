"use client";

import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MAX_SCOPE_CLIENTS, isAll, scopeLabel } from '../../lib/portfolio-scope';
import { useScope } from '../../lib/use-scope';
import { useAllClients } from '../../lib/use-all-clients';
import { Modal } from '../ui/Modal';
import { ClientPicker } from './ClientPicker';

const select = 'h-10 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100';

/**
 * "Périmètre" — which clients this page looks at: all of them, those carrying a private tag, or a chosen few (at most 50). The same control on every page of the
 * portfolio, kept in the URL and carried by the navigation. It is a filter of what is SHOWN: it opens no client, changes no organisation and writes nothing — and what
 * the server answers is always limited to the clients the person already belongs to.
 */
export function ScopeBar({ shown }: { /** How many clients the page actually lists in this scope (when it knows). */ shown?: number | null }) {
  const { scope, setScope } = useScope();
  const clients = useAllClients();
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const tags = useMemo(() => [...new Set((clients.data ?? []).flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })), [clients.data]);
  const total = clients.data?.length ?? null;
  const unknownIds = scope.ids.length > 0 && clients.data ? scope.ids.filter((id) => !clients.data!.some((c) => c.id === id)).length : 0;

  return (
    <div role="group" aria-label="Périmètre : clients affichés" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor="scope-select" className="text-sm font-medium text-slate-700 dark:text-slate-300">Périmètre</label>
      <select
        id="scope-select"
        value={scope.ids.length > 0 ? '__chosen' : scope.tag ? `tag:${scope.tag}` : ''}
        onChange={(e) => {
          const v = e.target.value;
          if (v === '__choose') { setPicked(new Set(scope.ids)); setChoosing(true); }
          else if (v === '') setScope({ tag: null, ids: [] });
          else if (v.startsWith('tag:')) setScope({ tag: v.slice(4), ids: [] });
        }}
        className={select}
      >
        <option value="">{`Tous vos clients${total !== null ? ` (${total})` : ''}`}</option>
        {tags.map((t) => <option key={t} value={`tag:${t}`}>{`Étiquette « ${t} »`}</option>)}
        {scope.tag && !tags.includes(scope.tag) && <option value={`tag:${scope.tag}`}>{`Étiquette « ${scope.tag} »`}</option>}
        {scope.ids.length > 0 && <option value="__chosen">{scopeLabel(scope, total)}</option>}
        <option value="__choose">Choisir des clients…</option>
      </select>
      <span className="text-sm text-slate-700 dark:text-slate-300" aria-live="polite">
        {!isAll(scope) && <>{typeof shown === 'number' ? `${shown} affiché${shown > 1 ? 's' : ''}` : ''}</>}
        {unknownIds > 0 && <span className="text-amber-800 dark:text-amber-300"> · {unknownIds} client{unknownIds > 1 ? 's' : ''} du lien {unknownIds > 1 ? 'ne sont' : 'n’est'} pas dans votre portefeuille (ignoré{unknownIds > 1 ? 's' : ''})</span>}
      </span>
      {!isAll(scope) && <button type="button" onClick={() => setScope({ tag: null, ids: [] })} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300"><X size={13} aria-hidden />Tout afficher</button>}
      <span className="ml-auto text-xs text-slate-600 dark:text-slate-400">Affichage seulement : rien n’est ouvert ni modifié chez vos clients.</span>
      {choosing && (
        <Modal open onClose={() => setChoosing(false)} title="Choisir les clients à afficher" description={`Jusqu’à ${MAX_SCOPE_CLIENTS} clients. Ce choix filtre l’affichage des pages du portefeuille ; il ne change rien chez eux.`} width="lg"
          footer={<div className="flex justify-end gap-2"><button type="button" onClick={() => setChoosing(false)} className="min-h-10 rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Annuler</button><button type="button" disabled={picked.size === 0 || picked.size > MAX_SCOPE_CLIENTS} onClick={() => { setScope({ tag: null, ids: [...picked] }); setChoosing(false); }} className="min-h-10 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600">{`Afficher ${picked.size} client${picked.size > 1 ? 's' : ''}`}</button></div>}>
          <ClientPicker selected={picked} onChange={setPicked} label="Clients" />
          {picked.size > MAX_SCOPE_CLIENTS && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">Au plus {MAX_SCOPE_CLIENTS} clients : utilisez une étiquette pour un périmètre plus large.</p>}
        </Modal>
      )}
    </div>
  );
}
