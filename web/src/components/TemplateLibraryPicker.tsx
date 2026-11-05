"use client";

import { Copy, Eye, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { useToast } from '../lib/toast-context';
import { TemplatePreview } from './TemplatePreview';
import { TemplateThumbnail } from './TemplateThumbnail';

type PickerKind = 'scenario' | 'email-template' | 'page-template';

export type PickedItem = { id: string; name: string };

type RawItem = {
  id: string;
  name: string;
  category: string;
  organizationId: string | null;
  description?: string;
  subject?: string;
  contentType?: 'PLAINTEXT' | 'HTML';
  body?: string;
  bodyHtml?: string;
  difficulty?: string;
  tags?: string[];
  isRecommended?: boolean;
};

const ENDPOINTS: Record<PickerKind, string> = {
  scenario: '/scenarios',
  'email-template': '/email-templates?activeOnly=true',
  'page-template': '/page-templates?activeOnly=true',
};

const TITLES: Record<PickerKind, string> = {
  scenario: 'Bibliothèque de scénarios Humely',
  'email-template': "Choisir un modèle d'e-mail",
  'page-template': 'Choisir une page de destination',
};

/** Page/e-mail templates are rendered from their already-stored, already-sanitized body (GET .../:id/preview) —
 * never re-sanitized through the draft-content endpoint, which would strip a system template's own <style>
 * (see PageTemplatesService.renderPreview). Scenarios keep the POST flow: their body already went through the
 * strict sanitizer at seed time, so re-sanitizing it here is a harmless no-op, and /templates/preview is what
 * accepts the {contentType, body} shape scenarios come in (bodyHtml, no stored id to fetch from). */
function previewPath(kind: PickerKind, id: string): string | null {
  if (kind === 'page-template') return `/page-templates/${id}/preview`;
  if (kind === 'email-template') return `/email-templates/${id}/preview`;
  return null;
}

function normalizePreviewPayload(kind: PickerKind, item: RawItem) {
  // Only 'scenario' ever reaches POST /templates/preview (see previewPath above) — a scenario's
  // content is always an e-mail, so templateKind is fixed here rather than threaded through as a
  // prop nobody would ever set differently.
  if (kind === 'scenario') {
    return { contentType: 'HTML' as const, body: item.bodyHtml ?? '', subject: item.subject, templateKind: 'EMAIL' as const };
  }
  return { contentType: item.contentType ?? 'HTML', body: item.body ?? '', subject: item.subject, templateKind: 'EMAIL' as const };
}

/**
 * Shared browse/search/filter/preview/select experience for the three "pick something from a
 * library" moments in the campaign wizard (scenario, email template, landing page template) —
 * one component instead of three near-identical pickers, so their behavior never drifts apart.
 */
export function TemplateLibraryPicker({
  kind,
  open,
  onClose,
  onSelect,
  scope = 'all',
}: {
  kind: PickerKind;
  open: boolean;
  onClose: () => void;
  onSelect: (item: PickedItem) => void;
  /** 'library' restricts to Humely system items (Option B); 'mine' to the org's own (Option A). */
  scope?: 'all' | 'library' | 'mine';
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [sort, setSort] = useState<'name' | 'category'>('category');
  const [previewing, setPreviewing] = useState<RawItem | null>(null);
  // Échap closes the innermost layer only — the preview, else the picker — and never reaches the dialog underneath (e.g. the
  // campaign wizard), whose choices would otherwise be lost with it.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      if (previewing) setPreviewing(null); else onClose();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, previewing, onClose]);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewSubject, setPreviewSubject] = useState('');
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: items = [], isLoading } = useQuery<RawItem[]>({
    queryKey: ['library-picker', kind],
    queryFn: () => apiFetch(ENDPOINTS[kind]),
    enabled: open,
  });

  // Only scenarios support "Dupliquer" today — the global-vs-custom-copy distinction this task
  // introduced. Duplicating creates a fully independent, immediately-editable organization-owned
  // copy; the original global template is never touched.
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch<PickedItem>(`/scenarios/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['library-picker', kind] });
      toast.success(`« ${created.name} » ajouté à vos modèles personnalisés.`);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });

  const previewMutation = useMutation({
    mutationFn: (item: RawItem) => {
      const path = previewPath(kind, item.id);
      return path
        ? apiFetch<{ html: string; subject?: string }>(path)
        : apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify(normalizePreviewPayload(kind, item)) });
    },
    onSuccess: (result) => { setPreviewHtml(result.html); setPreviewSubject(result.subject ?? ''); },
  });

  function openPreview(item: RawItem) {
    setPreviewing(item);
    setPreviewHtml('');
    previewMutation.mutate(item);
  }

  const categories = useMemo(() => ['Toutes', ...Array.from(new Set(items.map((i) => i.category)))], [items]);
  const filtered = useMemo(() => items
    .filter((i) => (scope === 'library' ? i.organizationId === null : scope === 'mine' ? i.organizationId !== null : true))
    .filter((i) => category === 'Toutes' || i.category === category)
    .filter((i) => i.name.toLowerCase().includes(search.toLowerCase()) || (i.description ?? '').toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : a.category.localeCompare(b.category) || a.name.localeCompare(b.name))),
  [items, scope, category, search, sort]);

  if (!open) return null;

  // Above z-100 so this still floats over the campaign wizard dialog when opened from one of its steps.
  return (
    <div className="fixed inset-0 z-[101] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-6 py-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{TITLES[kind]}</h3>
          <button onClick={onClose} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"><X size={18} /></button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-100 dark:border-slate-800 px-6 py-3">
          <div className="relative flex-1 min-w-[160px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher…" className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-8 pr-3 text-xs" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-xs">
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'category')} className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-2 text-xs">
            <option value="category">Trier par catégorie</option>
            <option value="name">Trier par nom</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {isLoading && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}
          {!isLoading && filtered.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">Aucun résultat.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((item) => (
              <div key={item.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="h-28 w-full overflow-hidden border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800">
                  <TemplateThumbnail template={{ id: item.id, ...normalizePreviewPayload(kind, item) }} remotePath={previewPath(kind, item.id) ?? undefined} />
                </div>
                <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                    {item.isRecommended && <Sparkles size={13} className="shrink-0 text-amber-500" />}
                    {item.name}
                  </p>
                  {item.organizationId === null ? (
                    <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-500 dark:text-slate-400">Humely</span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-bold uppercase text-violet-600">Personnalisé</span>
                  )}
                </div>
                <span className="mt-1 inline-block w-fit rounded-full bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{item.category}{item.difficulty ? ` · ${item.difficulty}` : ''}</span>
                <p className="mt-2 flex-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{item.description || item.subject || 'Aucune description.'}</p>
                {item.tags && item.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.tags.slice(0, 4).map((tag) => <span key={tag} className="rounded-full bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[9px] font-medium text-slate-400 dark:text-slate-500">#{tag}</span>)}
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  <button onClick={() => openPreview(item)} className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"><Eye size={12} />Aperçu</button>
                  {kind === 'scenario' && item.organizationId === null && (
                    <button
                      onClick={() => duplicateMutation.mutate(item.id)}
                      disabled={duplicateMutation.isPending}
                      title="Créer une copie personnalisée que vous pouvez modifier"
                      className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Copy size={12} />Dupliquer
                    </button>
                  )}
                  <button onClick={() => onSelect({ id: item.id, name: item.name })} className="flex-1 rounded-lg bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-white">Sélectionner</button>
                </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {previewing && (
        <div className="fixed inset-0 z-[106] flex items-center justify-center bg-black/50 p-4" onClick={(e) => { e.stopPropagation(); setPreviewing(null); }}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">{previewing.name}</h3>
              <button onClick={() => setPreviewing(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"><X size={16} /></button>
            </div>
            {previewMutation.isPending ? <p className="text-sm text-slate-400 dark:text-slate-500">Chargement de l’aperçu…</p> : <TemplatePreview html={previewHtml} subject={kind !== 'page-template' ? previewSubject : undefined} />}
            <button onClick={() => onSelect({ id: previewing.id, name: previewing.name })} className="mt-4 w-full rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">Sélectionner ce template</button>
          </div>
        </div>
      )}
    </div>
  );
}
