"use client";

import { Copy, Eye, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { tx, useT } from '../lib/i18n';
import type { LibraryDifficulty } from '../lib/learning-types';
import { useToast } from '../lib/toast-context';
import { DIFFICULTY } from './library/library-meta';
import { TemplatePreview } from './TemplatePreview';
import { TemplateThumbnail } from './TemplateThumbnail';

type PickerKind = 'scenario' | 'email-template' | 'page-template';

export type PickedItem = { id: string; name: string };

export type PickerItem = RawItem;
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
  scenario: tx('Choisir un scénario'),
  'email-template': tx('Choisir un modèle d’e-mail'),
  'page-template': tx('Choisir une page de simulation'),
};
const INTROS: Record<PickerKind, string> = {
  scenario: tx('Chaque scénario comprend l’e-mail, la page de simulation et le parcours pédagogique.'),
  'email-template': tx('L’e-mail que recevront vos collaborateurs.'),
  'page-template': tx('La page affichée juste après le clic, avant la page pédagogique.'),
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

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/**
 * Shared browse/search/filter/preview/select experience for the three "pick something from a
 * library" moments in the campaign wizard (scenario, email template, landing page template) —
 * one component instead of three near-identical pickers, so their behavior never drifts apart.
 * A real dialog: focus moves into it and comes back to what opened it, Tab stays inside, Échap closes the innermost layer only.
 */
export function TemplateLibraryPicker({
  kind,
  open,
  onClose,
  onSelect,
  scope = 'all',
  source,
}: {
  kind: PickerKind;
  open: boolean;
  onClose: () => void;
  onSelect: (item: PickedItem) => void;
  /** 'library' restricts to Humely system items (Option B); 'mine' to the org's own (Option A). */
  scope?: 'all' | 'library' | 'mine';
  /**
   * The items and their renders, already at hand: the public guided tour (/demo/simulation), which has no session. Nothing is fetched, and
   * « Dupliquer » (which creates a copy in the organisation) is not offered. Unset in the application.
   */
  source?: { items: RawItem[]; render: (item: RawItem) => { html: string; subject?: string } };
}) {
  const t = useT();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  // '' = every category.
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<'name' | 'category'>('category');
  const [previewing, setPreviewing] = useState<RawItem | null>(null);
  // Échap closes the innermost layer only — the preview, else the picker — and never reaches the dialog underneath (e.g. the
  // campaign wizard), whose choices would otherwise be lost with it.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        if (previewing) setPreviewing(null); else onClose();
        return;
      }
      // Tab stays inside the picker (the dialog underneath has its own trap, which stands aside while a layer is open above it).
      if (event.key === 'Tab' && !previewing && panelRef.current) {
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) return;
        const first = items[0];
        const lastItem = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || !panelRef.current.contains(document.activeElement))) { event.preventDefault(); lastItem.focus(); }
        else if (!event.shiftKey && document.activeElement === lastItem) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, previewing, onClose]);

  // Focus: into the search field when the picker opens, back onto what opened it when it closes.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    searchRef.current?.focus();
    return () => opener?.focus?.();
  }, [open]);

  const [previewHtml, setPreviewHtml] = useState('');
  const [previewSubject, setPreviewSubject] = useState('');
  const queryClient = useQueryClient();
  const toast = useToast();

  const query = useQuery<RawItem[]>({
    queryKey: ['library-picker', kind],
    queryFn: () => apiFetch(ENDPOINTS[kind]),
    enabled: open && !source,
  });
  const items = useMemo(() => (source ? source.items : query.data ?? []), [source, query.data]);
  const isLoading = source ? false : query.isLoading;
  const isError = source ? false : query.isError;
  const refetch = query.refetch;

  // Only scenarios support "Dupliquer" today — the global-vs-custom-copy distinction this task
  // introduced. Duplicating creates a fully independent, immediately-editable organization-owned
  // copy; the original global template is never touched.
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch<PickedItem>(`/scenarios/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['library-picker', kind] });
      toast.success(t('« {name} » ajouté à vos modèles personnalisés.', { name: created.name }));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Duplication impossible')),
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
    if (source) {
      const rendered = source.render(item);
      setPreviewHtml(rendered.html);
      setPreviewSubject(rendered.subject ?? '');
      return;
    }
    setPreviewHtml('');
    previewMutation.mutate(item);
  }

  const categories = useMemo(() => Array.from(new Set(items.map((i) => i.category))), [items]);
  const filtered = useMemo(() => items
    .filter((i) => (scope === 'library' ? i.organizationId === null : scope === 'mine' ? i.organizationId !== null : true))
    .filter((i) => !category || i.category === category)
    .filter((i) => i.name.toLowerCase().includes(search.toLowerCase()) || (i.description ?? '').toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : a.category.localeCompare(b.category) || a.name.localeCompare(b.name))),
  [items, scope, category, search, sort]);

  if (!open) return null;

  const field = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
  const secondary = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';
  const choose = 'inline-flex min-h-9 flex-1 items-center justify-center rounded-lg bg-slate-950 px-3 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500';

  // Above z-100 so this still floats over the campaign wizard dialog when opened from one of its steps.
  return (
    <div className="fixed inset-0 z-[101] flex items-stretch justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[88vh] sm:max-w-4xl sm:rounded-2xl dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="min-w-0">
            <h3 id={titleId} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t(TITLES[kind])}</h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t(INTROS[kind])}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('Fermer')} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"><X size={18} aria-hidden /></button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3 sm:px-6 dark:border-slate-800">
          <div className="relative min-w-[12rem] flex-1">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input ref={searchRef} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Rechercher par nom ou description')} aria-label={t('Rechercher')} className={`${field} w-full pl-9`} />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('Filtrer par catégorie')} className={field}>
            <option value="">{t('Toutes les catégories')}</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'category')} aria-label={t('Trier')} className={field}>
            <option value="category">{t('Trier par catégorie')}</option>
            <option value="name">{t('Trier par nom')}</option>
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {isLoading && <p role="status" className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('Chargement…')}</p>}
          {isError && (
            <div role="alert" className="py-8 text-center text-sm text-slate-600 dark:text-slate-300">
              <p>{t('La bibliothèque n’a pas pu être chargée.')}</p>
              <button type="button" onClick={() => { void refetch(); }} className={`${secondary} mt-3`}><RefreshCw size={14} aria-hidden />{t('Réessayer')}</button>
            </div>
          )}
          {!isLoading && !isError && filtered.length === 0 && <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('Aucun résultat pour cette recherche.')}</p>}
          {!isLoading && !isError && filtered.length > 0 && <p aria-live="polite" className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('{count, plural, one {# modèle} other {# modèles}}', { count: filtered.length })}</p>}
          <ul className="grid gap-4 sm:grid-cols-2">
            {filtered.map((item) => {
              const level = item.difficulty ? DIFFICULTY[item.difficulty as LibraryDifficulty] : undefined;
              return (
                <li key={item.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="h-28 w-full overflow-hidden border-b border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800">
                    <TemplateThumbnail template={{ id: item.id, ...normalizePreviewPayload(kind, item) }} remotePath={previewPath(kind, item.id) ?? undefined} html={source ? source.render(item).html : undefined} />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h4 className="flex items-center gap-1.5 text-[15px] font-semibold leading-5 text-slate-950 dark:text-slate-100">
                        {item.isRecommended && <Sparkles size={14} aria-hidden className="shrink-0 text-amber-500" />}
                        {item.name}
                      </h4>
                      <span className={`shrink-0 text-xs font-medium ${item.organizationId === null ? 'text-slate-500 dark:text-slate-400' : 'text-violet-700 dark:text-violet-300'}`}>{item.organizationId === null ? 'Humely' : t('Personnalisé')}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{[item.category, level ? t('difficulté : {level}', { level: t(level.label).toLowerCase() }) : null].filter(Boolean).join(' · ')}</p>
                    <p className="mt-2 line-clamp-2 flex-1 text-sm leading-5 text-slate-600 dark:text-slate-300">{item.description || item.subject || t('Aucune description.')}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" onClick={() => openPreview(item)} aria-label={t('Aperçu : {name}', { name: item.name })} className={secondary}><Eye size={14} aria-hidden />{t('Aperçu')}</button>
                      {kind === 'scenario' && item.organizationId === null && !source && (
                        <button type="button" onClick={() => duplicateMutation.mutate(item.id)} disabled={duplicateMutation.isPending} aria-label={t('Dupliquer : {name}', { name: item.name })} title={t('Créer une copie personnalisée que vous pouvez modifier')} className={secondary}>
                          <Copy size={14} aria-hidden />{t('Dupliquer')}
                        </button>
                      )}
                      <button type="button" onClick={() => onSelect({ id: item.id, name: item.name })} aria-label={t('Choisir : {name}', { name: item.name })} className={choose}>{t('Choisir')}</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {previewing && (
        <div role="dialog" aria-modal="true" aria-label={previewing.name} className="fixed inset-0 z-[106] flex items-center justify-center bg-black/50 p-4" onClick={(e) => { e.stopPropagation(); setPreviewing(null); }}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">{previewing.name}</h3>
              <button type="button" onClick={() => setPreviewing(null)} aria-label={t('Fermer l’aperçu')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"><X size={16} aria-hidden /></button>
            </div>
            {previewMutation.isPending ? <p role="status" className="text-sm text-slate-500 dark:text-slate-400">{t('Chargement de l’aperçu…')}</p> : <TemplatePreview html={previewHtml} subject={kind !== 'page-template' ? previewSubject : undefined} />}
            <button type="button" onClick={() => onSelect({ id: previewing.id, name: previewing.name })} className={`${choose} mt-4 w-full`}>{t('Choisir ce modèle')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
