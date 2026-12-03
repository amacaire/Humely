"use client";

import { useMemo, useState } from 'react';
import { Mail, Palette } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import type { BrandState } from '../../../../lib/portfolio-advanced';
import type { BulkRun } from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { OrgAvatar } from '../../../../components/OrgAvatar';
import { BulkRunPanel } from '../../../../components/portfolio/BulkRunPanel';
import { ClientPicker } from '../../../../components/portfolio/ClientPicker';
import { PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { Note, StateLabel, control, focus, panel } from '../../../../components/portfolio/kit';

const quiet = `inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 ${focus}`;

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
 *
 * Laid out in the order of the work: set the brand, then spread it to the clients, with — beside them, not before them — what a collaborator will actually see.
 */
export default function BrandPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery<BrandState>({ queryKey: ['portfolio-brand'], queryFn: () => apiFetch('/portfolio/brand') });
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [sender, setSender] = useState<string | null>(null);
  const [newDefault, setNewDefault] = useState<boolean | null>(null);
  const [panelKind, setPanelKind] = useState<null | 'apply' | 'remove'>(null);

  const cabinetId = chosen !== undefined ? chosen : data?.defaultCabinetId ?? null;
  const cabinet = data?.cabinets.find((c) => c.id === cabinetId) ?? null;
  const senderValue = sender ?? cabinet?.senderName ?? '';
  const applyNew = newDefault ?? data?.applyToNewClients ?? true;
  const dirty = chosen !== undefined || sender !== null || newDefault !== null;

  const save = useMutation({
    mutationFn: async (input: { cabinetId: string | null; applyToNewClients: boolean; senderName?: string }) => {
      if (input.cabinetId && input.senderName !== undefined) await apiFetch(`/portfolio/brand/cabinet/${input.cabinetId}`, { method: 'PUT', body: JSON.stringify({ senderName: input.senderName }) });
      return apiFetch<BrandState>('/portfolio/brand/default', { method: 'PUT', body: JSON.stringify({ brandOrganizationId: input.cabinetId, applyToNewClients: input.applyToNewClients }) });
    },
    onSuccess: () => { setChosen(undefined); setSender(null); setNewDefault(null); void queryClient.invalidateQueries({ queryKey: ['portfolio-brand'] }); toast.success('Marque enregistrée.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Enregistrement impossible'),
  });
  const wearing = data?.clientsWearing ?? 0;

  return (
    <PortfolioShell title="Marque du cabinet" description="Votre logo et votre nom d’expéditeur sur les pages et les e-mails de vos clients." scoped={false}>
      {isLoading ? <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">La marque n’a pas pu être chargée. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></div>
        : !data || data.cabinets.length === 0 ? <EmptyState icon={Palette} title="Aucune organisation pour porter la marque" description="Il faut être propriétaire ou administrateur d’une organisation : son nom et son logo deviennent ceux du cabinet." />
        : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
            <div className="space-y-6">
              <section aria-labelledby="brand-cabinet" className={`${panel} p-5`}>
                <h2 id="brand-cabinet" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Votre marque</h2>
                <form className="mt-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ cabinetId, applyToNewClients: applyNew, ...(cabinet ? { senderName: senderValue } : {}) }); }}>
                  <label htmlFor="brand-org" className="block text-sm font-medium text-slate-800 dark:text-slate-200">Organisation qui porte la marque <span className="font-normal text-slate-600 dark:text-slate-400">(son nom et son logo)</span></label>
                  <select id="brand-org" value={cabinetId ?? ''} onChange={(e) => setChosen(e.target.value || null)} className={`${control} mt-1 w-full max-w-md`}>
                    <option value="">Aucune</option>
                    {data.cabinets.map((c) => <option key={c.id} value={c.id}>{c.name}{c.hasLogo ? '' : ' (sans logo)'}</option>)}
                  </select>
                  {cabinet && !cabinet.hasLogo && <p className="mt-1.5 text-xs text-amber-800 dark:text-amber-300">Cette organisation n’a pas de logo : ses clients afficheront son nom seul. Ajoutez-le dans Paramètres → Général de cette organisation.</p>}
                  {cabinet && (
                    <>
                      <label htmlFor="brand-sender" className="mt-4 block text-sm font-medium text-slate-800 dark:text-slate-200">Nom d’expéditeur des e-mails</label>
                      <input id="brand-sender" value={senderValue} onChange={(e) => setSender(e.target.value)} maxLength={120} placeholder={cabinet.name} className={`${control} mt-1 w-full max-w-md`} />
                      <p className="mt-1.5"><Note>Seul le nom change : l’adresse d’envoi reste celle du serveur de messagerie du client. Laissez vide pour utiliser le nom du cabinet.</Note></p>
                    </>
                  )}
                  <label className="mt-4 flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                    <input type="checkbox" checked={applyNew} onChange={(e) => setNewDefault(e.target.checked)} disabled={!cabinetId} className="h-4 w-4 rounded border-slate-300 text-violet-600" />
                    Les nouveaux clients portent cette marque par défaut
                  </label>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button type="submit" disabled={save.isPending || !dirty} className={`inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`}>{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
                    {dirty && !save.isPending && <button type="button" onClick={() => { setChosen(undefined); setSender(null); setNewDefault(null); }} className={`min-h-10 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:underline dark:text-slate-400 ${focus}`}>Annuler les changements</button>}
                  </div>
                </form>
              </section>

              <section aria-labelledby="brand-clients" className={`${panel} p-5`}>
                <h2 id="brand-clients" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Vos clients</h2>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
                  {data.defaultCabinetId
                    ? wearing > 0 ? <><StateLabel tone="good">{wearing} client{wearing > 1 ? 's' : ''}</StateLabel> porte{wearing > 1 ? 'nt' : ''} déjà la marque du cabinet.</> : 'Aucun client ne porte la marque du cabinet pour l’instant.'
                    : 'Choisissez et enregistrez un cabinet pour l’appliquer à vos clients.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={!data.defaultCabinetId} onClick={() => setPanelKind('apply')} className={quiet}>Appliquer à des clients…</button>
                  <button type="button" onClick={() => setPanelKind('remove')} className={quiet}>Retirer de clients…</button>
                </div>
              </section>
            </div>

            <aside aria-labelledby="brand-where" className={`${panel} p-5`}>
              <h2 id="brand-where" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Ce que voient vos clients</h2>
              {cabinet ? (
                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2.5"><OrgAvatar id={cabinet.id} name={cabinet.name} size="md" logoUrl={cabinet.logoUrl} /><span className="min-w-0 text-sm font-semibold text-slate-950 dark:text-slate-100">{cabinet.name}</span></div>
                  <p className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"><Mail size={14} aria-hidden className="mt-0.5 shrink-0" /><span className="min-w-0 break-words">De : <strong>{senderValue.trim() || cabinet.name}</strong> &lt;adresse d’envoi du client&gt;</span></p>
                </div>
              ) : <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Choisissez une organisation pour voir l’aperçu.</p>}
              <p className="mt-4 text-xs font-semibold text-slate-700 dark:text-slate-300">Où elle apparaît</p>
              <ul className="mt-1.5 list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-300">{data.surfaces.map((s) => <li key={s}>{s}</li>)}</ul>
              <p className="mt-3 text-xs font-semibold text-slate-800 dark:text-slate-200">{data.never}</p>
            </aside>
          </div>
        )}
      {panelKind && <ApplyPanel cabinetId={data?.defaultCabinetId ?? null} remove={panelKind === 'remove'} onClose={() => setPanelKind(null)} />}
    </PortfolioShell>
  );
}
