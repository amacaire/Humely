"use client";

import { Suspense, useMemo, useState } from 'react';
import { BookCopy } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { itemKey, itemPresence, groupLibrary, pushedLabel, pushLineText, type BulkResult, type BulkRun, type DistributionResponse, type LibraryItem, type LibraryResponse, type PushLine } from '../../../../lib/portfolio-tools';
import { useAllClients } from '../../../../lib/use-all-clients';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { BulkRunPanel } from '../../../../components/portfolio/BulkRunPanel';
import { useRefreshPortfolio } from '../../../../components/portfolio/BulkPanels';
import { ClientPicker } from '../../../../components/portfolio/ClientPicker';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { apiScopeParams, isAll, scopeLabel } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';

const field = 'h-10 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';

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
          <ul className="mt-1.5 space-y-0.5 border-l-2 border-slate-200 pl-3 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-400">
            {lines.map((l, i) => <li key={`${l.type}-${i}`}>{pushLineText(l)}</li>)}
            {dropped.length > 0 && <li>Liens retirés, car non poussés avec : {dropped.join(', ')}.</li>}
          </ul>
        ) : null;
      }}
      onApplied={refresh}
      helper={
        <ul className="list-disc space-y-0.5 pl-5 text-[11px] text-slate-600 dark:text-slate-400">
          <li>Un élément déjà poussé à un client n’est pas recopié : sa copie, peut-être modifiée, n’est jamais écrasée.</li>
          <li>Un lien vers un contenu Humely reste ; un lien vers un contenu poussé en même temps pointe vers sa copie chez le client ; tout autre lien est retiré.</li>
          {hasCourse && <li>Une formation arrive en <strong>brouillon</strong> : le client la relit et la publie. Ses images sont copiées dans son propre dossier.</li>}
        </ul>
      }
    >
      <ClientPicker selected={picked} onChange={setPicked} label="Clients destinataires" exclude={[sourceId]} />
    </BulkRunPanel>
  );
}

/** Under an item: in how many clients of the scope its copy went, and which — a disclosure, so a long list does not push the next item away. */
function Presence({ presence, loading, failed, all }: { presence: ReturnType<typeof itemPresence>; loading: boolean; failed: boolean; all: boolean }) {
  if (failed) return <p className="px-4 pb-2.5 pl-11 text-[11px] text-slate-600 dark:text-slate-400">Répartition indisponible pour le moment.</p>;
  if (loading || !presence) return <p className="px-4 pb-2.5 pl-11 text-[11px] text-slate-500 dark:text-slate-400" aria-hidden>…</p>;
  if (presence.total === 0) return <p className="px-4 pb-2.5 pl-11 text-[11px] text-slate-600 dark:text-slate-400">{all ? 'Aucun autre client.' : 'Aucun client dans ce périmètre.'}</p>;
  const noRight = presence.missing.filter((c) => !c.canCreate);
  return (
    <details className="px-4 pb-2.5 pl-11 text-[11px] text-slate-700 dark:text-slate-300">
      <summary className="cursor-pointer select-none rounded font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
        Chez {presence.present.length} client{presence.present.length > 1 ? 's' : ''} sur {presence.total}
      </summary>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        <div><p className="font-semibold text-emerald-800 dark:text-emerald-300">Copie poussée ({presence.present.length})</p><p className="break-words">{presence.present.length ? presence.present.map((c) => c.name).join(', ') : '—'}</p></div>
        <div><p className="font-semibold text-slate-800 dark:text-slate-200">Pas encore ({presence.missing.length})</p><p className="break-words">{presence.missing.length ? presence.missing.map((c) => c.name).join(', ') : '—'}</p>{noRight.length > 0 && <p className="mt-0.5 text-amber-800 dark:text-amber-300">Dont {noRight.length} où vous n’avez pas le droit de créer ce type de contenu : la poussée y sera refusée.</p>}</div>
      </div>
    </details>
  );
}

/**
 * "Bibliothèque" — content written once, in one of YOUR organisations, and pushed by copy to many clients. The source is any organisation where
 * the person may read that kind of content; the destination's own rules decide, per client, whether it receives it.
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

  const { data, isLoading, isError, refetch } = useQuery<LibraryResponse>({ queryKey: ['portfolio-library', sourceId], enabled: Boolean(sourceId), queryFn: () => apiFetch(`/portfolio/library?sourceOrganizationId=${sourceId}`) });
  // Where each item already went, among the clients of the scope. Its own request: the list above must not wait for it, and its failure must not hide the list.
  const scopeQuery = new URLSearchParams(apiScopeParams(scope)).toString();
  const distribution = useQuery<DistributionResponse>({
    queryKey: ['portfolio-library-distribution', sourceId, scopeQuery], enabled: Boolean(sourceId) && Boolean(data),
    queryFn: () => apiFetch(`/portfolio/library/distribution?sourceOrganizationId=${sourceId}${scopeQuery ? `&${scopeQuery}` : ''}`),
  });
  const groups = useMemo(() => groupLibrary(data?.items ?? []), [data]);
  const chosen = (data?.items ?? []).filter((i) => selected.has(itemKey(i)));
  const toggle = (item: LibraryItem) => { const next = new Set(selected); const k = itemKey(item); if (next.has(k)) next.delete(k); else next.add(k); setSelection({ source: sourceId, keys: next }); };

  return (
    <PortfolioShell
      title="Bibliothèque du cabinet"
      description="Créez un scénario, un modèle d’e-mail, une page ou une formation une fois, puis poussez-le chez vos clients. Toujours par copie, jamais partagé en direct."
    >
      <div>
        <label htmlFor="library-source" className="text-xs font-bold text-slate-900 dark:text-slate-100">Organisation source</label>
        <p className="text-[11px] text-slate-600 dark:text-slate-400">Celle où vous avez écrit le contenu (par exemple celle de votre cabinet).</p>
        <select id="library-source" value={sourceId} onChange={(e) => setChosenSource(e.target.value)} disabled={sources.length === 0} className={`${field} mt-1 w-full max-w-md`}>
          {sources.length === 0 && <option value="">Aucune organisation disponible</option>}
          {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {clients.isLoading || (sourceId && isLoading) ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement de la bibliothèque…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">La bibliothèque n’a pas pu être chargée. <button type="button" onClick={() => void refetch()} className="font-semibold underline underline-offset-2">Réessayer</button></div>
        : sources.length === 0 ? <EmptyState icon={BookCopy} title="Aucune organisation source" description="Il faut être propriétaire ou administrateur d’au moins une organisation pour y tenir une bibliothèque." />
        : !data || groups.length === 0 ? <EmptyState icon={BookCopy} title="Rien à pousser pour l’instant" description={`Aucun scénario, modèle d’e-mail, page ou formation propre à « ${data?.source.name ?? 'cette organisation'} » (ou vos droits n’y donnent pas accès à ces contenus).`} />
        : (
          <>
            <div className="space-y-4">
              {groups.map((g) => (
                <fieldset key={g.type} className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <legend className="ml-4 px-1 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">{g.label} · {g.items.length}</legend>
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {g.items.map((item) => (
                      <li key={itemKey(item)}>
                        <label className={`flex min-h-12 items-start gap-3 px-4 py-2.5 ${item.available ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50' : 'cursor-not-allowed opacity-70'}`}>
                          <input type="checkbox" checked={selected.has(itemKey(item))} disabled={!item.available} onChange={() => toggle(item)} className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-violet-600" />
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{item.name}</span>
                            <span className="block text-xs text-slate-600 dark:text-slate-400">{item.category} · {item.available ? pushedLabel(item.pushedTo) : item.reason}</span>
                          </span>
                        </label>
                        {item.available && <Presence presence={itemPresence(item, distribution.data)} loading={distribution.isLoading} failed={distribution.isError} all={isAll(scope)} />}
                      </li>
                    ))}
                  </ul>
                </fieldset>
              ))}
            </div>
            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
              <span className="text-sm text-slate-700 dark:text-slate-300" aria-live="polite">{chosen.length === 0 ? 'Cochez ce que vous voulez pousser.' : `${chosen.length} élément${chosen.length > 1 ? 's' : ''} choisi${chosen.length > 1 ? 's' : ''}`}</span>
              <button type="button" disabled={chosen.length === 0} onClick={() => setPushing(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-5 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950">Choisir les clients…</button>
            </div>
          </>
        )}
      {data && groups.length > 0 && <p className="text-xs text-slate-600 dark:text-slate-400">« Chez N clients » compte les copies poussées d’ici vers les clients du périmètre ({scopeLabel(scope, null).toLowerCase()}) ; il ne dit rien de ce qu’un client a modifié ou supprimé depuis, ni des contenus qu’il a créés lui-même.</p>}
      {pushing && <PushPanel open onClose={() => { setPushing(false); void refetch(); void distribution.refetch(); }} sourceId={sourceId} items={chosen} />}
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><LibraryPage /></Suspense>;
}
