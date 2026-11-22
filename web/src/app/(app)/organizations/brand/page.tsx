"use client";

import { useMemo, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import type { BrandState } from '../../../../lib/portfolio-advanced';
import type { BulkRun } from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { BulkRunPanel } from '../../../../components/portfolio/BulkRunPanel';
import { ClientPicker } from '../../../../components/portfolio/ClientPicker';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const field = 'h-10 w-full max-w-md rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';

/** Applies (or takes off) the cabinet's identity on a selection of clients, with the usual preview. */
function ApplyPanel({ cabinetId, remove, onClose }: { cabinetId: string | null; remove: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const ids = useMemo(() => [...picked], [picked]);
  return (
    <BulkRunPanel
      open onClose={onClose}
      title={remove ? 'Retirer la marque du cabinet de plusieurs clients' : 'Appliquer la marque du cabinet à plusieurs clients'}
      description={remove ? 'Les pages et e-mails de ces clients reprennent leur propre identité.' : 'Leurs collaborateurs verront le nom et le logo du cabinet, et les e-mails partiront sous son nom d’expéditeur. Chaque client reste libre de la retirer.'}
      ready={ids.length > 0 && ids.length <= 200 && (remove || Boolean(cabinetId))} formKey={JSON.stringify([cabinetId, remove, ids])}
      run={(dryRun) => apiFetch<BulkRun>('/portfolio/bulk/brand', { method: 'POST', body: JSON.stringify({ organizationIds: ids, brandOrganizationId: remove ? null : cabinetId, dryRun }) })}
      applyLabel={`${remove ? 'Retirer chez' : 'Appliquer à'} ${ids.length} client${ids.length > 1 ? 's' : ''}`}
      onApplied={() => { for (const k of ['portfolio-brand', 'portfolio']) void queryClient.invalidateQueries({ queryKey: [k] }); }}
    >
      <ClientPicker selected={picked} onChange={setPicked} label="Clients concernés" exclude={cabinetId ? [cabinetId] : []} />
    </BulkRunPanel>
  );
}

/**
 * "Marque du cabinet" — the cabinet's logo and sender name on its clients' employee pages and e-mails (white label). The cabinet is one of YOUR organisations
 * (the logo and name are those of that organisation). A new client can wear it by default; for the others it is applied from the portfolio, client by client's own
 * rules — and a client can always take it off itself. Simulations of phishing never wear it: they keep their scenario's sender.
 */
export default function BrandPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery<BrandState>({ queryKey: ['portfolio-brand'], queryFn: () => apiFetch('/portfolio/brand') });
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [sender, setSender] = useState<string | null>(null);
  const [panel, setPanel] = useState<null | 'apply' | 'remove'>(null);

  const cabinetId = chosen !== undefined ? chosen : data?.defaultCabinetId ?? null;
  const cabinet = data?.cabinets.find((c) => c.id === cabinetId) ?? null;
  const senderValue = sender ?? cabinet?.senderName ?? '';
  const applyNew = data?.applyToNewClients ?? true;

  const save = useMutation({
    mutationFn: async (input: { cabinetId: string | null; applyToNewClients: boolean; senderName?: string }) => {
      if (input.cabinetId && input.senderName !== undefined) await apiFetch(`/portfolio/brand/cabinet/${input.cabinetId}`, { method: 'PUT', body: JSON.stringify({ senderName: input.senderName }) });
      return apiFetch<BrandState>('/portfolio/brand/default', { method: 'PUT', body: JSON.stringify({ brandOrganizationId: input.cabinetId, applyToNewClients: input.applyToNewClients }) });
    },
    onSuccess: () => { setChosen(undefined); setSender(null); void queryClient.invalidateQueries({ queryKey: ['portfolio-brand'] }); toast.success('Marque enregistrée.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Enregistrement impossible'),
  });

  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Marque du cabinet</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Votre logo et votre nom d’expéditeur sur les pages et les e-mails de vos clients.</p>
      </div>
      <PortfolioNav />

      {isLoading ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">La marque n’a pas pu être chargée. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></div>
        : !data || data.cabinets.length === 0 ? <EmptyState icon={Palette} title="Aucune organisation pour porter la marque" description="Il faut être propriétaire ou administrateur d’une organisation : son nom et son logo deviennent ceux du cabinet." />
        : (
          <>
            <section aria-labelledby="brand-where" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 id="brand-where" className="text-sm font-bold text-slate-900 dark:text-slate-100">Où elle apparaît</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">{data.surfaces.map((s) => <li key={s}>{s}</li>)}</ul>
              <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">{data.never}</p>
            </section>

            <section aria-labelledby="brand-cabinet" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 id="brand-cabinet" className="text-sm font-bold text-slate-900 dark:text-slate-100">Votre cabinet</h3>
              <label htmlFor="brand-org" className="mt-3 block text-xs font-semibold text-slate-700 dark:text-slate-300">Organisation qui porte la marque (son nom et son logo)</label>
              <select id="brand-org" value={cabinetId ?? ''} onChange={(e) => setChosen(e.target.value || null)} className={`${field} mt-1`}>
                <option value="">Aucune</option>
                {data.cabinets.map((c) => <option key={c.id} value={c.id}>{c.name}{c.hasLogo ? '' : ' (sans logo)'}</option>)}
              </select>
              {cabinet && !cabinet.hasLogo && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">Cette organisation n’a pas de logo : ses clients afficheront son nom seul. Ajoutez-le dans Paramètres → Général de cette organisation.</p>}
              {cabinet && (
                <>
                  <label htmlFor="brand-sender" className="mt-4 block text-xs font-semibold text-slate-700 dark:text-slate-300">Nom d’expéditeur des e-mails</label>
                  <input id="brand-sender" value={senderValue} onChange={(e) => setSender(e.target.value)} maxLength={120} placeholder={cabinet.name} className={`${field} mt-1`} />
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Seul le nom change : l’adresse d’envoi reste celle du serveur de messagerie du client. Laissez vide pour utiliser le nom du cabinet.</p>
                </>
              )}
              <label className="mt-4 flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                <input type="checkbox" checked={applyNew} onChange={(e) => save.mutate({ cabinetId, applyToNewClients: e.target.checked })} disabled={!cabinetId || save.isPending} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
                Les nouveaux clients portent cette marque par défaut
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => save.mutate({ cabinetId, applyToNewClients: applyNew, ...(cabinet ? { senderName: senderValue } : {}) })} disabled={save.isPending || (chosen === undefined && sender === null)} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
              </div>
            </section>

            <section aria-labelledby="brand-clients" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 id="brand-clients" className="text-sm font-bold text-slate-900 dark:text-slate-100">Vos clients</h3>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{data.defaultCabinetId ? <><span className="inline-flex items-center gap-1 font-semibold text-emerald-800 dark:text-emerald-300"><Check size={13} aria-hidden />{data.clientsWearing} client{data.clientsWearing > 1 ? 's' : ''}</span> porte{data.clientsWearing > 1 ? 'nt' : ''} déjà la marque du cabinet.</> : 'Choisissez et enregistrez un cabinet pour l’appliquer à vos clients.'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={!data.defaultCabinetId} onClick={() => setPanel('apply')} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">Appliquer à des clients…</button>
                <button type="button" onClick={() => setPanel('remove')} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">Retirer de clients…</button>
              </div>
            </section>
          </>
        )}
      {panel && <ApplyPanel cabinetId={data?.defaultCabinetId ?? null} remove={panel === 'remove'} onClose={() => setPanel(null)} />}
    </div>
  );
}
