"use client";

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { STATUS_LABEL, SUBSCRIPTION_STATE_LABEL, type OrgStatus, type SubscriptionState } from '../../../../lib/portfolio-view';
import { ROLE_LABELS } from '../../../../components/RoleBadge';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';

type Reseller = { id: string; email: string; name: string; isActive: boolean; isPlatformAdmin: boolean; createdAt: string; organizationCount: number; canDistribute?: boolean; activatedBySelf?: boolean };
type Candidate = { id: string; email: string; name: string; canCreateOrganizations: boolean; isActive: boolean };
type ResellerOrg = { id: string; name: string; status: OrgStatus; role: string; createdAt: string; subscription: SubscriptionState; deletionRequested: boolean };
type HistoryEntry = { action: string; actorEmail: string; createdAt: string };

const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const inputClass = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-800 dark:bg-slate-900';

/**
 * Platform console — the accounts on the reseller offer. Until now the entitlement was a hand-made API call; here the Humely team finds an
 * account, grants or withdraws the offer, sees which organisations that account holds and who changed its status, and when. Withdrawing the
 * offer never deletes a client: the account only loses the ability to create more.
 */
export default function AdminResellersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [lookup, setLookup] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; label: string; grant: boolean } | null>(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(search), 250); return () => clearTimeout(t); }, [search]);
  const enabled = Boolean(user?.isPlatformAdmin);

  const { data: resellers = [], isLoading } = useQuery<Reseller[]>({ queryKey: ['admin-resellers', debounced], queryFn: () => apiFetch(`/admin/users/resellers${debounced ? `?search=${encodeURIComponent(debounced)}` : ''}`), enabled });
  const { data: candidates = [], isFetching: looking } = useQuery<Candidate[]>({ queryKey: ['admin-user-lookup', lookup], queryFn: () => apiFetch(`/admin/users?email=${encodeURIComponent(lookup)}`), enabled: enabled && lookup.length > 0 });
  const { data: orgs = [] } = useQuery<ResellerOrg[]>({ queryKey: ['admin-reseller-orgs', open], queryFn: () => apiFetch(`/admin/users/${open}/organizations`), enabled: enabled && Boolean(open) });
  const { data: history = [] } = useQuery<HistoryEntry[]>({ queryKey: ['admin-reseller-history', open], queryFn: () => apiFetch(`/admin/users/${open}/multi-tenant-history`), enabled: enabled && Boolean(open) });

  const toggle = useMutation({
    mutationFn: ({ id, grant }: { id: string; grant: boolean }) => apiFetch(`/admin/users/${id}/multi-tenant-access`, { method: 'PATCH', body: JSON.stringify({ canCreateOrganizations: grant }) }),
    onSuccess: (_, v) => { toast.success(v.grant ? 'Offre Revendeur accordée.' : 'Offre Revendeur retirée.'); setConfirm(null); for (const key of ['admin-resellers', 'admin-user-lookup', 'admin-reseller-history']) void queryClient.invalidateQueries({ queryKey: [key] }); },
    onError: (cause) => { setConfirm(null); toast.error(cause instanceof Error ? cause.message : 'Modification impossible'); },
  });

  const distributor = useMutation({
    mutationFn: ({ id, grant }: { id: string; grant: boolean }) => apiFetch(`/admin/users/${id}/distributor-access`, { method: 'PATCH', body: JSON.stringify({ canDistribute: grant }) }),
    onSuccess: (_, v) => { toast.success(v.grant ? 'Statut distributeur accordé.' : 'Statut distributeur retiré.'); void queryClient.invalidateQueries({ queryKey: ['admin-resellers'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Modification impossible'),
  });

  if (!enabled) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Administration</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Revendeurs et cabinets</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">Les comptes qui peuvent créer et gérer plusieurs organisations clientes. Retirer l’offre ne supprime aucun client : le compte ne peut simplement plus en créer.</p>
      </div>

      <section aria-labelledby="grant-title" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 id="grant-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Accorder l’offre à un compte</h3>
        <form onSubmit={(e) => { e.preventDefault(); setLookup(grantEmail.trim().toLowerCase()); }} className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="grant-email" className="sr-only">Adresse e-mail du compte</label>
          <input id="grant-email" type="email" value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} placeholder="adresse e-mail exacte du compte" className={`${inputClass} w-72 max-w-full`} />
          <button type="submit" disabled={!grantEmail.trim()} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-40">Rechercher</button>
        </form>
        {lookup && !looking && candidates.length === 0 && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Aucun compte avec cette adresse.</p>}
        {candidates.map((c) => (
          <div key={c.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
            <p className="text-sm text-slate-800 dark:text-slate-200"><strong className="font-semibold">{c.name}</strong> · {c.email} {c.canCreateOrganizations && <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Déjà revendeur</span>}</p>
            {!c.canCreateOrganizations && <button type="button" onClick={() => setConfirm({ id: c.id, label: c.email, grant: true })} className="inline-flex min-h-10 items-center rounded-xl bg-amber-600 px-4 text-xs font-semibold text-white outline-none hover:bg-amber-500 focus-visible:ring-2 focus-visible:ring-amber-500">Accorder l’offre Revendeur</button>}
          </div>
        ))}
      </section>

      <section aria-labelledby="list-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="list-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Comptes sur l’offre ({resellers.length})</h3>
          <div className="relative w-64 max-w-full">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom ou adresse" aria-label="Rechercher un revendeur" className={`${inputClass} w-full pl-8`} />
          </div>
        </div>
        {isLoading ? <p className="mt-3 text-sm text-slate-500">Chargement…</p> : resellers.length === 0 ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Aucun compte ne correspond.</p> : (
          <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {resellers.map((r) => {
              const expanded = open === r.id;
              return (
                <li key={r.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <button type="button" onClick={() => setOpen(expanded ? null : r.id)} aria-expanded={expanded} className="flex min-w-0 items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                      {expanded ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{r.name}</span><span className="block truncate text-xs text-slate-500 dark:text-slate-400">{r.email} · compte créé le {date(r.createdAt)}{r.activatedBySelf ? ' · statut activé par la personne' : ''}</span></span>
                    </button>
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">{r.organizationCount} organisation{r.organizationCount > 1 ? 's' : ''}</span>
                      <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"><input type="checkbox" checked={Boolean(r.canDistribute)} disabled={distributor.isPending} onChange={(e) => distributor.mutate({ id: r.id, grant: e.target.checked })} className="h-4 w-4 rounded border-slate-300 text-amber-600" />Distributeur</label>
                      <button type="button" onClick={() => setConfirm({ id: r.id, label: r.email, grant: false })} className="inline-flex min-h-9 items-center rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-400 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10">Retirer l’offre</button>
                    </div>
                  </div>
                  {expanded && (
                    <div className="grid gap-5 border-t border-slate-100 bg-slate-50/60 px-5 py-4 lg:grid-cols-[2fr_1fr] dark:border-slate-800 dark:bg-slate-800/30">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Organisations</h4>
                        <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                          {orgs.map((o) => <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-xs"><span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-200">{o.name}{o.status !== 'ACTIVE' && <span className="ml-2 text-slate-500">· {STATUS_LABEL[o.status]}</span>}{o.deletionRequested && <span className="ml-2 font-semibold text-rose-700 dark:text-rose-300">· suppression demandée</span>}</span><span className="shrink-0 text-slate-500 dark:text-slate-400">{ROLE_LABELS[o.role] ?? o.role} · {SUBSCRIPTION_STATE_LABEL[o.subscription]} · {date(o.createdAt)}</span></li>)}
                          {orgs.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">Aucune organisation.</li>}
                        </ul>
                      </div>
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Historique de l’offre</h4>
                        <ul className="mt-2 space-y-1.5 text-xs">
                          {history.map((h, i) => <li key={i} className="text-slate-700 dark:text-slate-300"><span className={h.action === 'MULTI_TENANT_ACCESS_GRANTED' ? 'font-semibold text-emerald-700 dark:text-emerald-300' : 'font-semibold text-rose-700 dark:text-rose-300'}>{h.action === 'MULTI_TENANT_ACCESS_GRANTED' ? 'Accordée' : 'Retirée'}</span> le {date(h.createdAt)} par {h.actorEmail}</li>)}
                          {history.length === 0 && <li className="text-slate-500">Aucun événement enregistré.</li>}
                        </ul>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {confirm && (
        <ConfirmActionDialog
          tone={confirm.grant ? 'primary' : 'danger'}
          title={confirm.grant ? 'Accorder l’offre Revendeur ?' : 'Retirer l’offre Revendeur ?'}
          description={confirm.grant ? `${confirm.label} pourra créer et gérer plusieurs organisations.` : `${confirm.label} ne pourra plus créer d’organisation.`}
          details={confirm.grant ? ['Chaque organisation créée démarre sa propre période d’essai.', 'L’action est enregistrée dans l’historique de l’offre.'] : ['Aucune organisation existante n’est supprimée ni modifiée.', 'Le compte garde ses accès actuels.']}
          confirmLabel={confirm.grant ? 'Accorder' : 'Retirer'}
          pending={toggle.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => toggle.mutate({ id: confirm.id, grant: confirm.grant })}
        />
      )}
    </div>
  );
}
