"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, RefreshCw, Star, type LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { languageLabel } from '../../lib/template-languages';
import { ActiveFilters } from '../library/LibraryToolbar';
import type { GalleryVocab } from './gallery-vocab';
import { GalleryCard, type GalleryItem } from './GalleryCard';
import { GalleryPreviewModal } from './GalleryPreviewModal';
import { GalleryToolbar } from './GalleryToolbar';
import { countBy, filterItems, inScope, isFiltering, neighboursOf, NO_FILTERS, pageOf, type Filters, type Scope } from './gallery-model';
import { RenameTemplateModal, useTemplateFavorites } from '../studio/template-library';
import { TranslateTemplateModal } from '../TranslateTemplateModal';
import { ConfirmDialog } from '../ui/ConfirmDialog';

type PageTemplate = GalleryItem;

/** A card while the gallery loads: the same frame as a real one (picture, three lines, buttons), so nothing jumps when the pages arrive. */
function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ aspectRatio: '10 / 7' }} />
      <div className="space-y-3 p-5">
        <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-slate-800" />
        <div className="h-10 w-full rounded-xl bg-slate-100 dark:bg-slate-800" />
      </div>
    </div>
  );
}

const ghostButton = 'inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';
const primaryLink = 'inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500';

export type GalleryConfig = {
  /** The kind of template: its API path and its routes ("/page-templates", "/email-templates"). */
  base: '/page-templates' | '/email-templates';
  kind: 'page' | 'email';
  title: string;
  intro: string;
  vocab: GalleryVocab;
  Icon: LucideIcon;
};

/**
 * The gallery of one kind of template — the person's own and the Humely library — shared by the simulation pages and the e-mail templates: same scopes, filters, favourites, preview,
 * states and actions; the words and the routes come from `config`. (The routes /page-templates and /email-templates are thin wrappers around it.)
 */
export function TemplateGalleryPage({ config }: { config: GalleryConfig }) {
  const { base, kind, vocab, Icon } = config;
  const queryKey = [base.slice(1)];
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canCreate = hasPermission('templates.create');
  const canDelete = hasPermission('templates.delete');
  const canEditOrg = hasPermission('templates.edit_org');
  const canEditOwn = hasPermission('templates.edit_own');
  const canEdit = (template: PageTemplate) => canEditOrg || (canEditOwn && template.createdBy === user?.id);

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [pages, setPages] = useState(1);
  const [previewing, setPreviewing] = useState<PageTemplate | null>(null);
  const [translating, setTranslating] = useState<PageTemplate | null>(null);
  const [deleting, setDeleting] = useState<PageTemplate | null>(null);
  const [renaming, setRenaming] = useState<PageTemplate | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const favorites = useTemplateFavorites(kind);

  const { data: templates = [], isLoading, isError, refetch } = useQuery<PageTemplate[]>({ queryKey, queryFn: () => apiFetch(base), retry: 1 });

  // Changing what is looked for brings the list back to its first screen; changing scope also drops the filters that belong to the other one (its categories, languages, statuses).
  const update = (patch: Partial<Filters>) => { setFilters((f) => ({ ...f, ...patch })); setPages(1); };
  const setScope = (scope: Scope) => { setFilters((f) => ({ ...f, scope, category: '', language: '', status: 'Tous' })); setPages(1); };
  const reset = () => { setFilters((f) => ({ ...NO_FILTERS, scope: f.scope, sort: f.sort })); setPages(1); };
  const toggleFavorite = (id: string) => {
    const page = templates.find((t) => t.id === id);
    if (page) setAnnouncement(favorites.ids.has(id) ? vocab.favoriteRemoved(page.name) : vocab.favoriteAdded(page.name));
    favorites.toggle(id);
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`${base}/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success(vocab.deleted); void queryClient.invalidateQueries({ queryKey }); setDeleting(null); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ name: string }>(`${base}/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => { toast.success(vocab.duplicated(created.name)); void queryClient.invalidateQueries({ queryKey }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const translateMutation = useMutation({
    mutationFn: ({ id, language }: { id: string; language: string }) => apiFetch<{ id: string }>(`${base}/${id}/translate`, { method: 'POST', body: JSON.stringify({ language }) }),
    onSuccess: (created) => {
      toast.success('Traduction créée — modifiez-la pour y ajouter le texte traduit.');
      void queryClient.invalidateQueries({ queryKey });
      setTranslating(null);
      router.push(`${base}/${created.id}`);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Traduction impossible'),
  });

  const mine = useMemo(() => inScope(templates, 'mine'), [templates]);
  const library = useMemo(() => inScope(templates, 'library'), [templates]);
  const scoped = filters.scope === 'mine' ? mine : library;
  const categories = useMemo(() => countBy(scoped, (t) => t.category), [scoped]);
  const languages = useMemo(() => countBy(scoped, (t) => t.language), [scoped]);
  const filtered = useMemo(() => filterItems(scoped, filters, favorites.ids), [scoped, filters, favorites.ids]);
  const { shown, rest } = pageOf(filtered, pages);
  const favoritesCount = scoped.filter((t) => favorites.ids.has(t.id)).length;
  const multiLanguage = languages.length > 1;
  const narrowed = isFiltering(filters);

  const chips = [
    filters.category ? { key: 'category', label: filters.category, remove: () => update({ category: '' }) } : null,
    filters.language ? { key: 'language', label: languageLabel(filters.language), remove: () => update({ language: '' }) } : null,
    filters.scope === 'mine' && filters.status !== 'Tous' ? { key: 'status', label: filters.status === 'Actifs' ? vocab.activeLabel : 'Brouillons', remove: () => update({ status: 'Tous' }) } : null,
    filters.search.trim() ? { key: 'search', label: `« ${filters.search.trim()} »`, remove: () => update({ search: '' }) } : null,
    filters.favoritesOnly ? { key: 'favorites', label: 'Mes favoris', remove: () => update({ favoritesOnly: false }) } : null,
  ].filter((c): c is { key: string; label: string; remove: () => void } => c !== null);

  const count = vocab.count(filtered.length, scoped.length);
  const noFavoriteAtAll = filters.favoritesOnly && favoritesCount === 0 && chips.length === 1;
  const editAction = (t: PageTemplate) => (t.organizationId !== null && canEdit(t) ? () => router.push(t.editorMode === 'VISUAL' ? `${base}/${t.id}/editor` : `${base}/${t.id}`) : undefined);
  const duplicateAction = (t: PageTemplate) => (canCreate ? () => duplicateMutation.mutate(t.id) : undefined);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{config.title}</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-500 dark:text-slate-400">{config.intro}</p>
        </div>
        {canCreate && <Link href={`${base}/new`} className={primaryLink}><Plus size={16} aria-hidden />{vocab.create}</Link>}
      </header>

      {!isError && (isLoading || templates.length > 0) && <GalleryToolbar vocab={vocab} filters={filters} onChange={(patch) => ('scope' in patch && patch.scope ? setScope(patch.scope) : update(patch))} counts={{ mine: mine.length, library: library.length }} categories={categories} languages={languages} favoritesCount={favoritesCount} canSeeStatus />}

      <p className="sr-only" aria-live="polite">{announcement}</p>

      {isLoading && <div role="status" className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <CardSkeleton key={i} />)}<span className="sr-only">Chargement…</span></div>}

      {isError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
          <p className="font-semibold">{vocab.loadError}</p>
          <p className="mt-1">Vérifiez votre connexion, puis réessayez. Si le problème persiste, contactez le support.</p>
          <button type="button" onClick={() => { void refetch(); }} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-900 dark:text-rose-200"><RefreshCw size={15} aria-hidden />Réessayer</button>
        </div>
      )}

      {!isLoading && !isError && (
        <>
          {scoped.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
              <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"><Icon size={20} /></span>
              <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{filters.scope === 'mine' ? vocab.emptyMineTitle : vocab.emptyLibraryTitle}</p>
              <p className="mx-auto mt-1 max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{filters.scope === 'mine' ? vocab.emptyMineText : vocab.emptyLibraryText}</p>
              {filters.scope === 'mine' && (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {canCreate && <Link href={`${base}/new`} className={primaryLink}><Plus size={16} aria-hidden />{vocab.create}</Link>}
                  {library.length > 0 && <button type="button" onClick={() => setScope('library')} className={ghostButton}>Parcourir la bibliothèque Humely</button>}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p aria-live="polite" className="text-sm text-slate-500 dark:text-slate-400">{count}</p>
                <ActiveFilters chips={chips} onReset={reset} />
              </div>
              {filters.scope === 'library' && canCreate && filtered.length > 0 && <p className="-mt-2 text-sm text-slate-500 dark:text-slate-400">{vocab.libraryHint}</p>}
              {favorites.failed && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">Vos favoris n’ont pas pu être chargés : les étoiles peuvent être inexactes. Rechargez la page pour réessayer.</p>}

              {filtered.length === 0 ? (
                noFavoriteAtAll ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                    <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-500/10"><Star size={20} /></span>
                    <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">Vous n’avez pas encore de favori</p>
                    <p className="mx-auto mt-1 max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{vocab.noFavoriteText}</p>
                    <button type="button" onClick={() => update({ favoritesOnly: false })} className={`${ghostButton} mt-5`}>{vocab.seeAll}</button>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
                    <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{filters.favoritesOnly ? 'Aucun de vos favoris ne correspond à ces filtres.' : vocab.noResult}</p>
                    <p className="mx-auto mt-1 max-w-md text-sm leading-5 text-slate-500 dark:text-slate-400">{vocab.noResultText}</p>
                    {narrowed && <button type="button" onClick={reset} className={`${ghostButton} mt-5`}>Réinitialiser les filtres</button>}
                  </div>
                )
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {shown.map((template) => (
                    <li key={template.id} className="flex min-w-0">
                      <GalleryCard
                        vocab={vocab}
                        remoteBase={base}
                        page={template}
                        favorite={favorites.ids.has(template.id)}
                        onToggleFavorite={toggleFavorite}
                        onPreview={setPreviewing}
                        multiLanguage={multiLanguage}
                        actions={{
                          onEdit: editAction(template),
                          onRename: template.organizationId !== null && canEdit(template) ? () => setRenaming(template) : undefined,
                          // A visual template opens straight in the Studio; its description, category, language and status are on its details page.
                          onDetails: template.organizationId !== null && canEdit(template) && template.editorMode === 'VISUAL' ? () => router.push(`${base}/${template.id}`) : undefined,
                          onDuplicate: duplicateAction(template),
                          onTranslate: canCreate ? () => setTranslating(template) : undefined,
                          onDelete: template.organizationId !== null && canDelete ? () => setDeleting(template) : undefined,
                          deleteDisabledReason: typeof template.usageCount === 'number' && template.usageCount > 0 ? vocab.deleteBlocked(template.usageCount) : undefined,
                        }}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {rest > 0 && (
                <div className="text-center">
                  <button type="button" onClick={() => setPages((n) => n + 1)} className={`${ghostButton} min-h-11 px-5`}>{vocab.showRest(rest)}</button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {previewing && (
        <GalleryPreviewModal
          vocab={vocab}
          remoteBase={base}
          page={previewing}
          favorite={favorites.ids.has(previewing.id)}
          onToggleFavorite={() => toggleFavorite(previewing.id)}
          neighbours={neighboursOf(filtered, previewing.id)}
          onNavigate={setPreviewing}
          onEdit={editAction(previewing)}
          onDuplicate={editAction(previewing) ? undefined : duplicateAction(previewing)}
          multiLanguage={multiLanguage}
          onClose={() => setPreviewing(null)}
        />
      )}

      <RenameTemplateModal kind={kind} template={renaming} onClose={() => setRenaming(null)} />

      <TranslateTemplateModal
        open={translating !== null}
        onClose={() => setTranslating(null)}
        excludeLanguage={translating?.language}
        pending={translateMutation.isPending}
        onPick={(lang) => translating && translateMutation.mutate({ id: translating.id, language: lang })}
      />

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        pending={deleteMutation.isPending}
        title={vocab.deleteTitle}
        description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={vocab.deleteConsequences}
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
