"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ImagePlus, Loader2, Search, Star, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { apiFetch, apiUpload, getApiOrigin } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { fieldClass } from './controls';

export type StudioAsset = { id: string; name: string; category: string; mime: string; sizeBytes: number; width: number | null; height: number | null; isSystem: boolean; usageCount: number; createdAt: string };
export const ASSET_CATEGORIES = ['Logos', 'Illustrations', 'Arrière-plans', 'Icônes', 'Images'] as const;
export const assetUrl = (id: string) => `${getApiOrigin()}/studio-assets/${id}`;
const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`);

/**
 * The shared image library. Two uses of one component: a compact PICKER inside the editor (click to use an image, upload in
 * place) and the full MANAGER page (rename, re-categorise, delete, see where each is used). The same upload path either way:
 * the server checks type, size and content, and re-encodes the image.
 */
export function AssetLibrary({ onPick, selectedId, manage = false, compact = false }: { onPick?: (asset: StudioAsset) => void; selectedId?: string | null; manage?: boolean; compact?: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const assets = useQuery<StudioAsset[]>({ queryKey: ['studio-assets', search, category], queryFn: () => apiFetch(`/studio/assets?${new URLSearchParams({ ...(search ? { search } : {}), ...(category ? { category } : {}) })}`) });
  const favorites = useQuery<{ asset: string[] }>({ queryKey: ['studio-favorites'], queryFn: () => apiFetch('/studio/favorites') });
  const favIds = new Set(favorites.data?.asset ?? []);
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['studio-assets'] }); };

  const upload = useMutation({
    mutationFn: async (files: File[]) => { const out: StudioAsset[] = []; for (const f of files) out.push(await apiUpload<StudioAsset>('/studio/assets', f, 'file', category ? { category } : undefined)); return out; },
    onSuccess: (created) => { refresh(); toast.success(created.length > 1 ? `${created.length} images ajoutées.` : `« ${created[0].name} » ajoutée.`); if (created.length === 1 && onPick) onPick(created[0]); },
    onError: (cause) => { refresh(); toast.error(cause instanceof Error ? cause.message : 'Import impossible'); },
  });
  const rename = useMutation({ mutationFn: (v: { id: string; name?: string; category?: string }) => apiFetch(`/studio/assets/${v.id}`, { method: 'PATCH', body: JSON.stringify({ name: v.name, category: v.category }) }), onSuccess: refresh, onError: (c) => toast.error(c instanceof Error ? c.message : 'Modification impossible') });
  const remove = useMutation({ mutationFn: (id: string) => apiFetch(`/studio/assets/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Ressource supprimée.'); }, onError: (c) => toast.error(c instanceof Error ? c.message : 'Suppression impossible') });
  const favorite = useMutation({ mutationFn: (v: { id: string; on: boolean }) => apiFetch(`/studio/favorites/asset/${v.id}`, { method: v.on ? 'PUT' : 'DELETE' }), onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['studio-favorites'] }) });

  const list = (assets.data ?? []).filter((a) => !favoritesOnly || favIds.has(a.id));
  const take = (files: FileList | null) => { if (files && files.length) upload.mutate([...files]); };

  return (
    <div className="space-y-3" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragOver(true); } }} onDragLeave={() => setDragOver(false)} onDrop={(e) => { e.preventDefault(); setDragOver(false); take(e.dataTransfer.files); }}>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input aria-label="Rechercher une ressource" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher…" className={`${fieldClass} pl-8`} />
        </div>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={upload.isPending} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-60">
          {upload.isPending ? <Loader2 size={14} aria-hidden className="animate-spin" /> : <ImagePlus size={14} aria-hidden />}Importer
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par catégorie">
        {['', ...ASSET_CATEGORIES].map((c) => (
          <button key={c || 'all'} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={`h-7 rounded-full px-2.5 text-[11px] font-semibold ${category === c ? 'bg-slate-900 text-white dark:bg-violet-600' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}>{c || 'Toutes'}</button>
        ))}
        <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((v) => !v)} className={`ml-auto flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold ${favoritesOnly ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'}`}><Star size={11} aria-hidden />Favoris</button>
      </div>

      {dragOver && <p className="rounded-xl border-2 border-dashed border-violet-400 bg-violet-50 px-3 py-6 text-center text-xs font-semibold text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">Déposez vos images ici</p>}
      {assets.isLoading && <div role="status" aria-label="Chargement" className="grid grid-cols-3 gap-2">{[0, 1, 2].map((i) => <div key={i} className="aspect-square animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}</div>}
      {assets.isError && <p role="alert" className="text-xs text-rose-600">Impossible de charger la bibliothèque.</p>}
      {!assets.isLoading && list.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center dark:border-slate-700">
          <ImagePlus size={22} aria-hidden className="mx-auto text-slate-400" />
          <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">{search || category || favoritesOnly ? 'Aucune ressource ne correspond.' : 'Votre bibliothèque est vide'}</p>
          <p className="mx-auto mt-1 max-w-[16rem] text-[11px] leading-4 text-slate-500 dark:text-slate-400">PNG, JPEG ou WebP, 2 Mo maximum. Une fois importée, une image se réutilise dans toutes vos pages et e-mails.</p>
        </div>
      )}

      <ul className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'}`}>
        {list.map((a) => (
          <li key={a.id} className={`group relative overflow-hidden rounded-xl border bg-white dark:bg-slate-900 ${selectedId === a.id ? 'border-violet-500 ring-2 ring-violet-300' : 'border-slate-200 dark:border-slate-800'}`}>
            <button type="button" disabled={!onPick} onClick={() => onPick?.(a)} aria-label={onPick ? `Utiliser « ${a.name} »` : a.name} className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-default">
              <span className="flex aspect-[4/3] items-center justify-center bg-[conic-gradient(#f1f5f9_25%,#e2e8f0_0_50%,#f1f5f9_0_75%,#e2e8f0_0)] [background-size:12px_12px] dark:bg-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element -- a user-uploaded library image served by the API */}
                <img src={assetUrl(a.id)} alt={a.name} loading="lazy" className="max-h-full max-w-full object-contain" />
              </span>
              <span className="block truncate px-2 pt-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200">{a.name}</span>
              <span className="block truncate px-2 pb-1.5 text-[10px] text-slate-500 dark:text-slate-400">{a.isSystem ? 'Humely · ' : ''}{a.category} · {size(a.sizeBytes)}{a.width ? ` · ${a.width}×${a.height}` : ''}</span>
            </button>
            {selectedId === a.id && <span aria-hidden className="absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white"><Check size={11} /></span>}
            <button type="button" onClick={() => favorite.mutate({ id: a.id, on: !favIds.has(a.id) })} aria-label={favIds.has(a.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={favIds.has(a.id)} className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 shadow ${favIds.has(a.id) ? 'text-amber-500' : 'text-slate-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100'}`}><Star size={12} aria-hidden fill={favIds.has(a.id) ? 'currentColor' : 'none'} /></button>
            {manage && !a.isSystem && (
              <div className="space-y-1.5 border-t border-slate-100 p-2 dark:border-slate-800">
                <input aria-label={`Renommer ${a.name}`} defaultValue={a.name} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== a.name) rename.mutate({ id: a.id, name: v }); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} className="h-7 w-full rounded-md border border-slate-200 bg-white px-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
                <div className="flex items-center gap-1.5">
                  <select aria-label={`Catégorie de ${a.name}`} value={a.category} onChange={(e) => rename.mutate({ id: a.id, category: e.target.value })} className="h-7 min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-1 text-[11px] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">{ASSET_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                  <button type="button" onClick={() => { if (a.usageCount > 0 || window.confirm(`Supprimer « ${a.name} » ?`)) remove.mutate(a.id); }} aria-label={`Supprimer ${a.name}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden /></button>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">{a.usageCount > 0 ? `Utilisée dans ${a.usageCount} élément${a.usageCount > 1 ? 's' : ''}` : 'Non utilisée'}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
