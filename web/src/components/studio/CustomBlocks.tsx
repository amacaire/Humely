"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Loader2, Pencil, Puzzle, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { cloneBlock } from '../../lib/studio/doc-ops';
import { useToast } from '../../lib/toast-context';
import type { TemplateBlock } from '../../lib/template-blocks';
import { Modal } from '../ui/Modal';
import { fieldClass } from './controls';

export type CustomBlock = { id: string; name: string; category: string; kind: 'email' | 'page' | 'both'; blocks: TemplateBlock[]; isFavorite: boolean; updatedAt: string };
const KEY = 'studio-custom-blocks';
const KIND_LABEL = { email: 'E-mails uniquement', page: 'Pages uniquement', both: 'E-mails et pages' } as const;
const errorText = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

function useCustomBlocks(kind: 'page' | 'email') {
  return useQuery<CustomBlock[]>({ queryKey: [KEY, kind], queryFn: () => apiFetch(`/studio/custom-blocks?kind=${kind}`) });
}

/** The organisation's own components in the library: click to insert a COPY (fresh ids) — later edits to a component never reach a template. */
export function CustomBlocksSection({ kind, query, onAdd }: { kind: 'page' | 'email'; query: string; onAdd: (blocks: TemplateBlock[]) => void }) {
  const { hasPermission } = useAuth();
  const list = useCustomBlocks(kind);
  const [managed, setManaged] = useState<CustomBlock | null>(null);
  const q = query.trim().toLowerCase();
  const items = (list.data ?? []).filter((c) => !q || `${c.name} ${c.category}`.toLowerCase().includes(q));
  if (list.isLoading || (!list.data?.length && !list.isError)) {
    return list.isLoading ? null : (
      <div>
        <h3 className="mb-2 px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Mes composants</h3>
        <p className="rounded-xl border border-dashed border-slate-300 px-3 py-3 text-[11px] leading-4 text-slate-500 dark:border-slate-700 dark:text-slate-400">Sélectionnez un bloc sur la page, puis « Enregistrer comme composant » dans ses propriétés : il sera réutilisable dans tous vos modèles.</p>
      </div>
    );
  }
  const categories = [...new Set(items.map((c) => c.category))];
  const canEdit = hasPermission('templates.edit_org');
  return (
    <div>
      <h3 className="mb-2 px-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Mes composants</h3>
      {list.isError && <p role="alert" className="text-[11px] text-rose-600">Composants indisponibles pour le moment.</p>}
      {items.length === 0 && q && <p className="text-[11px] text-slate-500">Aucun composant ne correspond.</p>}
      <div className="space-y-3">
        {categories.map((cat) => (
          <div key={cat}>
            {categories.length > 1 && <p className="mb-1 px-0.5 text-[10px] font-semibold text-slate-400">{cat}</p>}
            <ul className="space-y-1.5">
              {items.filter((c) => c.category === cat).map((c) => (
                <li key={c.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => onAdd(c.blocks.map((b) => cloneBlock(b)))} title="Cliquer pour insérer une copie" className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left outline-none transition hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-500/50">
                    <Puzzle size={14} aria-hidden className="shrink-0 text-violet-600" />
                    <span className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{c.name}</span><span className="block text-[10px] text-slate-400">{c.blocks.length} bloc{c.blocks.length > 1 ? 's' : ''}</span></span>
                    {c.isFavorite && <Star size={12} aria-label="Favori" className="ml-auto shrink-0 fill-amber-400 text-amber-400" />}
                  </button>
                  <button type="button" onClick={() => setManaged(c)} aria-label={`Gérer le composant ${c.name}`} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><Pencil size={13} aria-hidden /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <ManageComponentDialog component={managed} canEdit={canEdit} onClose={() => setManaged(null)} kind={kind} />
    </div>
  );
}

function ManageComponentDialog({ component, canEdit, onClose, kind }: { component: CustomBlock | null; canEdit: boolean; onClose: () => void; kind: 'page' | 'email' }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<{ id: string; name: string; category: string; kindValue: CustomBlock['kind'] } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = component ? (draft?.id === component.id ? draft : { id: component.id, name: component.name, category: component.category, kindValue: component.kind }) : null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: [KEY] });
  const close = () => { setDraft(null); setConfirmDelete(false); onClose(); };

  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) => apiFetch(`/studio/custom-blocks/${component!.id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: async () => { await refresh(); toast.success('Composant mis à jour.'); close(); },
    onError: (cause) => toast.error(errorText(cause, 'Mise à jour impossible')),
  });
  const favorite = useMutation({
    mutationFn: () => apiFetch(`/studio/custom-blocks/${component!.id}`, { method: 'PATCH', body: JSON.stringify({ isFavorite: !component!.isFavorite }) }),
    onSuccess: async () => { await refresh(); close(); },
    onError: (cause) => toast.error(errorText(cause, 'Mise à jour impossible')),
  });
  const duplicate = useMutation({
    mutationFn: () => apiFetch(`/studio/custom-blocks/${component!.id}/duplicate`, { method: 'POST' }),
    onSuccess: async () => { await refresh(); toast.success('Composant dupliqué.'); close(); },
    onError: (cause) => toast.error(errorText(cause, 'Duplication impossible')),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/studio/custom-blocks/${component!.id}`, { method: 'DELETE' }),
    onSuccess: async () => { await refresh(); toast.success('Composant supprimé. Les modèles qui l’utilisent ne sont pas modifiés.'); close(); },
    onError: (cause) => toast.error(errorText(cause, 'Suppression impossible')),
  });
  const busy = save.isPending || favorite.isPending || duplicate.isPending || remove.isPending;

  return (
    <Modal open={Boolean(component)} onClose={close} title="Gérer le composant" description="Les modèles qui l’ont déjà utilisé gardent leur propre copie." width="md">
      {component && form && (
        <div className="space-y-4">
          <div>
            <label htmlFor="cb-name" className="mb-1 block text-[11px] font-semibold text-slate-500">Nom</label>
            <input id="cb-name" value={form.name} disabled={!canEdit} maxLength={80} onChange={(e) => setDraft({ ...form, name: e.target.value })} className={`${fieldClass} h-10`} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cb-cat" className="mb-1 block text-[11px] font-semibold text-slate-500">Catégorie</label>
              <input id="cb-cat" value={form.category} disabled={!canEdit} maxLength={60} onChange={(e) => setDraft({ ...form, category: e.target.value })} className={`${fieldClass} h-10`} />
            </div>
            <div>
              <label htmlFor="cb-kind" className="mb-1 block text-[11px] font-semibold text-slate-500">Utilisable dans</label>
              <select id="cb-kind" value={form.kindValue} disabled={!canEdit} onChange={(e) => setDraft({ ...form, kindValue: e.target.value as CustomBlock['kind'] })} className={`${fieldClass} h-10`}>{(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </div>
          </div>
          {!canEdit && <p className="text-[11px] text-slate-500">Seules les personnes qui peuvent modifier les modèles de l’organisation changent ou suppriment un composant. Vous pouvez en dupliquer une copie.</p>}
          {confirmDelete ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-rose-50 px-3 py-2.5 text-xs text-rose-900 dark:bg-rose-500/10 dark:text-rose-200">
              <span className="min-w-0 flex-1">Supprimer « {component.name} » pour toute l’organisation ?</span>
              <button type="button" onClick={() => setConfirmDelete(false)} className="font-semibold underline">Non</button>
              <button type="button" disabled={busy} onClick={() => remove.mutate()} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-700 px-3 font-semibold text-white hover:bg-rose-600">{remove.isPending && <Loader2 size={13} aria-hidden className="animate-spin" />}Supprimer</button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button type="button" disabled={busy} onClick={() => duplicate.mutate()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Copy size={13} aria-hidden />Dupliquer</button>
              {canEdit && <button type="button" disabled={busy} onClick={() => favorite.mutate()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Star size={13} aria-hidden className={component.isFavorite ? 'fill-amber-400 text-amber-400' : ''} />{component.isFavorite ? 'Retirer des favoris' : 'Mettre en favori'}</button>}
              {canEdit && <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden />Supprimer</button>}
              {canEdit && <button type="button" disabled={busy || !form.name.trim()} onClick={() => save.mutate({ name: form.name, category: form.category, kind: form.kindValue })} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50">{save.isPending && <Loader2 size={13} aria-hidden className="animate-spin" />}Enregistrer</button>}
            </div>
          )}
          <span className="sr-only">{kind}</span>
        </div>
      )}
    </Modal>
  );
}

/** « Enregistrer comme composant » for the selected block: the block (with its content) becomes reusable across the organisation's templates. */
export function SaveComponentDialog({ open, onClose, block, kind }: { open: boolean; onClose: () => void; block: TemplateBlock | null; kind: 'page' | 'email' }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Général');
  const [scope, setScope] = useState<CustomBlock['kind']>(kind === 'email' ? 'email' : 'both');
  const create = useMutation({
    mutationFn: () => apiFetch('/studio/custom-blocks', { method: 'POST', body: JSON.stringify({ name, category, kind: scope, blocks: [block] }) }),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: [KEY] }); toast.success('Composant enregistré : retrouvez-le dans « Mes composants ».'); setName(''); onClose(); },
  });
  return (
    <Modal open={open} onClose={onClose} title="Enregistrer comme composant" description="Il sera disponible dans tous les modèles de votre organisation." width="md"
      footer={<><button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">Annuler</button>
        <button type="button" disabled={create.isPending || !name.trim() || !block} onClick={() => create.mutate()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">{create.isPending && <Loader2 size={15} aria-hidden className="animate-spin" />}Enregistrer</button></>}>
      <div className="space-y-4">
        <div><label htmlFor="sc-name" className="mb-1 block text-[11px] font-semibold text-slate-500">Nom du composant</label><input id="sc-name" data-autofocus value={name} onChange={(e) => { create.reset(); setName(e.target.value); }} maxLength={80} placeholder="Ex. Signature du service RH" className={`${fieldClass} h-10`} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label htmlFor="sc-cat" className="mb-1 block text-[11px] font-semibold text-slate-500">Catégorie</label><input id="sc-cat" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} className={`${fieldClass} h-10`} /></div>
          <div><label htmlFor="sc-kind" className="mb-1 block text-[11px] font-semibold text-slate-500">Utilisable dans</label><select id="sc-kind" value={scope} onChange={(e) => setScope(e.target.value as CustomBlock['kind'])} className={`${fieldClass} h-10`}>{(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></div>
        </div>
        {create.isError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{errorText(create.error, 'Enregistrement impossible')}</p>}
        <p className="text-[11px] leading-4 text-slate-500">Le composant est une copie : le modifier plus tard ne change pas les modèles qui l’ont déjà utilisé.</p>
      </div>
    </Modal>
  );
}
