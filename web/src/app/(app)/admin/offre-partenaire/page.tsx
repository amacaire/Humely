"use client";

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import type { Tier as PublicTier } from '../../../../lib/portfolio-advanced';

/** The platform sees the whole tier, including the margin guard (minimum net price per collaborator, in cents); a partner never does. */
type Tier = PublicTier & { minNetPerSeatCents?: number | null };
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';

type Offer = { id: string; name: string; currency: string; tiers: Tier[]; terms: string; termsVersion: number; selfServiceEnabled: boolean; tierBasis?: 'CLIENTS' | 'COLLABORATORS'; wholesaleEnabled?: boolean; publishedAt: string | null };
type Both = { published: Offer | null; draft: Offer | null };
const input = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-800 dark:bg-slate-900';
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';

/**
 * Platform console — the partner offer. The grid and the terms are a COMMERCIAL decision: nothing is pre-filled, and with no published offer accounts have no grid
 * and cannot activate by themselves. A draft is edited freely; publishing makes it THE offer (the previous one is archived), and the terms version goes up only
 * when the terms text changed.
 */
export default function PartnerOfferAdminPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const enabled = Boolean(user?.isPlatformAdmin);
  const { data } = useQuery<Both>({ queryKey: ['admin-partner-offer'], queryFn: () => apiFetch('/admin/partner-offer'), enabled });
  const base = data?.draft ?? data?.published ?? null;
  const [form, setForm] = useState<{ name: string; terms: string; selfServiceEnabled: boolean; tierBasis: 'CLIENTS' | 'COLLABORATORS'; wholesaleEnabled: boolean; tiers: Array<{ minClients: string; discountPercent: string; minNet: string }> } | null>(null);
  const [confirm, setConfirm] = useState<'publish' | 'unpublish' | null>(null);
  const current = form ?? { name: base?.name ?? '', terms: base?.terms ?? '', selfServiceEnabled: base?.selfServiceEnabled ?? false, tierBasis: base?.tierBasis ?? 'CLIENTS', wholesaleEnabled: base?.wholesaleEnabled ?? false, tiers: (base?.tiers ?? []).map((t) => ({ minClients: String(t.minClients), discountPercent: String(t.discountPercent), minNet: t.minNetPerSeatCents ? String(t.minNetPerSeatCents / 100) : '' })) };
  const refresh = () => { setForm(null); void queryClient.invalidateQueries({ queryKey: ['admin-partner-offer'] }); };
  const fail = (e: unknown) => { setConfirm(null); toast.error(e instanceof Error ? e.message : 'Action impossible'); };

  const save = useMutation({
    mutationFn: () => apiFetch('/admin/partner-offer/draft', { method: 'PUT', body: JSON.stringify({ name: current.name, currency: 'EUR', terms: current.terms, selfServiceEnabled: current.selfServiceEnabled, tierBasis: current.tierBasis, wholesaleEnabled: current.wholesaleEnabled, tiers: current.tiers.map((t) => ({ minClients: Number(t.minClients), discountPercent: Number(t.discountPercent), minNetPerSeatCents: t.minNet.trim() === '' ? null : Math.round(Number(t.minNet.replace(',', '.')) * 100) })) }) }),
    onSuccess: () => { refresh(); toast.success('Brouillon enregistré.'); }, onError: fail,
  });
  const publish = useMutation({ mutationFn: () => apiFetch('/admin/partner-offer/publish', { method: 'POST', body: '{}' }), onSuccess: () => { setConfirm(null); refresh(); toast.success('Offre publiée.'); }, onError: fail });
  const unpublish = useMutation({ mutationFn: () => apiFetch('/admin/partner-offer/published', { method: 'DELETE' }), onSuccess: () => { setConfirm(null); refresh(); toast.success('Offre retirée.'); }, onError: fail });
  const set = (patch: Partial<typeof current>) => setForm({ ...current, ...patch });

  if (!enabled) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Administration</Link>
      <div>
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Offre partenaire</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{data?.published ? <>Offre publiée : <strong>{data.published.name}</strong> (conditions version {data.published.termsVersion}), activation en libre-service {data.published.selfServiceEnabled ? 'ouverte' : 'fermée'}.</> : 'Aucune offre publiée : les revendeurs n’ont pas de grille de remise et personne ne peut s’activer seul.'}</p>
      </div>

      <section aria-labelledby="draft-title" className={card}>
        <h3 id="draft-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{data?.draft ? 'Brouillon' : data?.published ? 'Nouveau brouillon (à partir de l’offre publiée)' : 'Nouveau brouillon'}</h3>
        <div className="mt-3 space-y-4">
          <div><label htmlFor="offer-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Nom de l’offre</label><input id="offer-name" value={current.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} className={`${input} mt-1 w-full max-w-md`} /></div>
          <fieldset>
            <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">Remise de volume (sur les prix publics)</legend>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">À partir de N clients payants, X % de remise. Les remises ne baissent pas quand le volume monte. Aucune valeur par défaut : c’est une décision commerciale.</p>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">Le <strong>prix net minimal</strong> est le garde-fou de marge : une remise ne peut pas amener un client sous ce prix net par collaborateur et par mois (la remise est alors réduite). Il reste interne à Humely : un partenaire ne le voit jamais.</p>
            {current.tiers.some((t) => Number(t.discountPercent) > 0 && t.minNet.trim() === '') && <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><strong>Garde-fou non réglé</strong> sur {current.tiers.filter((t) => Number(t.discountPercent) > 0 && t.minNet.trim() === '').length} palier(s) : une remise peut descendre sous votre coût. À renseigner dès que votre coût par collaborateur est connu, avant de publier.</p>}
            {current.tiers.map((t, i) => (
              <div key={i} className="mt-2 flex flex-wrap items-end gap-2">
                <div><label htmlFor={`tier-min-${i}`} className="block text-[11px] text-slate-600 dark:text-slate-400">À partir de ({current.tierBasis === 'COLLABORATORS' ? 'collaborateurs gérés' : 'clients'})</label><input id={`tier-min-${i}`} type="number" min={1} value={t.minClients} onChange={(e) => set({ tiers: current.tiers.map((x, j) => (j === i ? { ...x, minClients: e.target.value } : x)) })} className={`${input} w-32`} /></div>
                <div><label htmlFor={`tier-pct-${i}`} className="block text-[11px] text-slate-600 dark:text-slate-400">Remise (%)</label><input id={`tier-pct-${i}`} type="number" min={0} max={90} step={0.5} value={t.discountPercent} onChange={(e) => set({ tiers: current.tiers.map((x, j) => (j === i ? { ...x, discountPercent: e.target.value } : x)) })} className={`${input} w-28`} /></div>
                <div><label htmlFor={`tier-net-${i}`} className="block text-[11px] text-slate-600 dark:text-slate-400">Prix net minimal / collaborateur (€)</label><input id={`tier-net-${i}`} type="text" inputMode="decimal" placeholder="non réglé" value={t.minNet} onChange={(e) => set({ tiers: current.tiers.map((x, j) => (j === i ? { ...x, minNet: e.target.value } : x)) })} className={`${input} w-40`} /></div>
                <button type="button" onClick={() => set({ tiers: current.tiers.filter((_, j) => j !== i) })} aria-label={`Supprimer le palier ${i + 1}`} className="inline-flex min-h-10 items-center rounded-lg px-2.5 text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300"><Trash2 size={14} aria-hidden /></button>
              </div>
            ))}
            {current.tiers.length < 10 && <button type="button" onClick={() => set({ tiers: [...current.tiers, { minClients: '', discountPercent: '', minNet: '' }] })} className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-amber-800 outline-none hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-500 dark:text-amber-300 dark:hover:bg-amber-500/10"><Plus size={13} aria-hidden />Ajouter un palier</button>}
          </fieldset>
          <div>
            <label htmlFor="offer-basis" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Ce que comptent les paliers</label>
            <select id="offer-basis" value={current.tierBasis} onChange={(e) => set({ tierBasis: e.target.value as 'CLIENTS' | 'COLLABORATORS' })} className={`${input} mt-1`}>
              <option value="CLIENTS">Le nombre de clients facturés</option>
              <option value="COLLABORATORS">Le nombre de collaborateurs gérés (tous clients confondus)</option>
            </select>
            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">Le champ « À partir de » des paliers ci-dessus se lit dans cette unité.</p>
          </div>
          <div><label htmlFor="offer-terms" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Conditions que le revendeur accepte</label><textarea id="offer-terms" rows={6} value={current.terms} onChange={(e) => set({ terms: e.target.value })} maxLength={20000} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-800 dark:bg-slate-900" /></div>
          <label className="flex min-h-10 cursor-pointer items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200"><input type="checkbox" checked={current.selfServiceEnabled} onChange={(e) => set({ selfServiceEnabled: e.target.checked })} className="mt-1 h-4 w-4 rounded border-slate-300 text-amber-600" /><span>Ouvrir l’activation en libre-service du statut de revendeur<span className="block text-xs text-slate-600 dark:text-slate-400">Tout propriétaire d’une organisation pourra s’activer seul en acceptant ces conditions. Les conditions sont obligatoires.</span></span></label>
          <label className="flex min-h-10 cursor-pointer items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200"><input type="checkbox" checked={current.wholesaleEnabled} onChange={(e) => set({ wholesaleEnabled: e.target.checked })} className="mt-1 h-4 w-4 rounded border-slate-300 text-amber-600" /><span>Autoriser la facturation de gros<span className="block text-xs text-slate-600 dark:text-slate-400">Un revendeur pourra faire facturer ses clients par Humely à prix de gros (prix public moins la remise de volume), au lieu que chaque client s’abonne seul. Désactivé par défaut : décision commerciale à prendre avant d’ouvrir.</span></span></label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => save.mutate()} disabled={save.isPending || !current.name.trim()} className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">Enregistrer le brouillon</button>
          <button type="button" onClick={() => setConfirm('publish')} disabled={!data?.draft || form !== null} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-40 dark:bg-amber-600 dark:hover:bg-amber-500">Publier le brouillon</button>
          {data?.published && <button type="button" onClick={() => setConfirm('unpublish')} className="inline-flex min-h-10 items-center rounded-xl border border-rose-200 px-4 text-xs font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-400 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10">Retirer l’offre publiée</button>}
        </div>
        {form !== null && <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">Modifications non enregistrées : enregistrez le brouillon avant de le publier.</p>}
      </section>
      {confirm === 'publish' && <ConfirmActionDialog title="Publier cette offre ?" description="Elle devient l’offre en vigueur : la grille s’applique aux estimations des revendeurs, et l’activation en libre-service suit le réglage choisi. L’offre précédente est archivée." confirmLabel="Publier" pending={publish.isPending} onCancel={() => setConfirm(null)} onConfirm={() => publish.mutate()} />}
      {confirm === 'unpublish' && <ConfirmActionDialog tone="danger" title="Retirer l’offre publiée ?" description="Plus de grille de remise, et plus d’activation en libre-service. Les revendeurs déjà activés le restent." confirmLabel="Retirer" pending={unpublish.isPending} onCancel={() => setConfirm(null)} onConfirm={() => unpublish.mutate()} />}
    </div>
  );
}
