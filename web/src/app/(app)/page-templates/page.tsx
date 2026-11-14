"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FileStack, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { sortTemplates } from '../../../lib/template-sort';
import { TemplatePreview } from '../../../components/TemplatePreview';
import { TemplateGalleryCard, type GalleryTemplate } from '../../../components/TemplateGalleryCard';
import { type SortKey } from '../../../components/TemplateGalleryFilters';
import { TemplateLibraryHeader } from '../../../components/TemplateLibraryHeader';
import { RenameTemplateModal, useTemplateFavorites } from '../../../components/studio/template-library';
import { TranslateTemplateModal } from '../../../components/TranslateTemplateModal';
import { EmptyState } from '../../../components/analytics/EmptyState';
import { Modal } from '../../../components/ui/Modal';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';

type PageTemplate = GalleryTemplate & {
  editorMode?: 'HTML' | 'VISUAL';
  description: string;
  createdBy: string | null;
};

export default function PageTemplatesLibrary() {
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const canCreate = hasPermission('templates.create');
  const canDelete = hasPermission('templates.delete');
  const canEditOrg = hasPermission('templates.edit_org');
  const canEditOwn = hasPermission('templates.edit_own');
  const canEdit = (template: PageTemplate) => canEditOrg || (canEditOwn && template.createdBy === user?.id);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'library'>('mine');
  const [status, setStatus] = useState<'Tous' | 'Actifs' | 'Brouillons'>('Tous');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [language, setLanguage] = useState('Toutes');
  const [sort, setSort] = useState<SortKey>('newest');
  const [previewing, setPreviewing] = useState<PageTemplate | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [translating, setTranslating] = useState<PageTemplate | null>(null);
  const [deleting, setDeleting] = useState<PageTemplate | null>(null);
  const [renaming, setRenaming] = useState<PageTemplate | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const favorites = useTemplateFavorites('page');

  const { data: templates = [], isLoading } = useQuery<PageTemplate[]>({ queryKey: ['page-templates'], queryFn: () => apiFetch('/page-templates') });

  const previewMutation = useMutation({
    // Renders the STORED body (GET .../:id/preview) — never re-sanitized through the draft-content endpoint,
    // which would strip a system template's own <style> (see PageTemplatesService.renderPreview).
    mutationFn: (template: PageTemplate) => apiFetch<{ html: string }>(`/page-templates/${template.id}/preview`),
    onSuccess: (result) => setPreviewHtml(result.html),
  });

  function openPreview(template: PageTemplate) {
    setPreviewing(template);
    setPreviewHtml('');
    previewMutation.mutate(template);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/page-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Page supprimée.');
      queryClient.invalidateQueries({ queryKey: ['page-templates'] });
      setDeleting(null);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ name: string }>(`/page-templates/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      toast.success(`Page dupliquée : « ${created.name} ».`);
      queryClient.invalidateQueries({ queryKey: ['page-templates'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const translateMutation = useMutation({
    mutationFn: ({ id, language }: { id: string; language: string }) => apiFetch<{ id: string }>(`/page-templates/${id}/translate`, { method: 'POST', body: JSON.stringify({ language }) }),
    onSuccess: (created) => {
      toast.success('Traduction créée — modifiez-la pour y ajouter le texte traduit.');
      queryClient.invalidateQueries({ queryKey: ['page-templates'] });
      setTranslating(null);
      router.push(`/page-templates/${created.id}`);
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Traduction impossible'),
  });

  const tabTemplates = useMemo(() => templates.filter((t) => (tab === 'mine' ? t.organizationId !== null : t.organizationId === null)), [templates, tab]);
  const categories = useMemo(() => Array.from(new Set(tabTemplates.map((t) => t.category))).sort(), [tabTemplates]);
  const languages = useMemo(() => Array.from(new Set(tabTemplates.map((t) => t.language))).sort(), [tabTemplates]);

  const filtered = useMemo(() => {
    const byStatus = tabTemplates.filter((t) => {
      if (tab !== 'mine' || status === 'Tous') return true;
      return status === 'Actifs' ? t.isActive : !t.isActive;
    });
    const byFilters = byStatus
      .filter((t) => category === 'Toutes' || t.category === category)
      .filter((t) => language === 'Toutes' || t.language === language)
      .filter((t) => !favoritesOnly || favorites.ids.has(t.id))
      .filter((t) => t.name.toLowerCase().includes(search.toLowerCase()));
    return sortTemplates(byFilters, sort);
  }, [tabTemplates, tab, status, category, language, search, sort, favoritesOnly, favorites.ids]);

  const resetFilters = () => { setSearch(''); setCategory('Toutes'); setLanguage('Toutes'); setStatus('Tous'); };

  return (
    <div className="space-y-6">
      <TemplateLibraryHeader
        title="Pages de simulation"
        description="La page qui s’affiche juste après un clic dans une simulation, avant la révélation pédagogique. Tout formulaire y est neutralisé."
        createHref="/page-templates/new"
        createLabel="Créer une page"
        canCreate={canCreate}
        tab={tab}
        onTabChange={setTab}
        mineLabel="Mes pages"
        status={status}
        onStatusChange={setStatus}
        search={search} onSearchChange={setSearch}
        categories={categories} category={category} onCategoryChange={setCategory}
        languages={languages} language={language} onLanguageChange={setLanguage}
        sort={sort} onSortChange={setSort}
        favoritesOnly={favoritesOnly} onFavoritesOnlyChange={setFavoritesOnly}
      />

      {isLoading && <div role="status" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}<span className="sr-only">Chargement…</span></div>}
      {!isLoading && filtered.length > 0 && (
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <p aria-live="polite">{filtered.length} {filtered.length > 1 ? 'pages' : 'page'}{filtered.length < tabTemplates.length ? ` sur ${tabTemplates.length}` : ''}</p>
          {filtered.length < tabTemplates.length && <button type="button" onClick={resetFilters} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
        </div>
      )}
      {!isLoading && tabTemplates.length === 0 && (
        <EmptyState
          icon={FileStack}
          title={tab === 'mine' ? 'Aucune page pour le moment' : 'Aucune page dans la bibliothèque'}
          description={tab === 'mine' ? 'Créez votre première page de simulation — la réplique affichée après un clic dans une campagne.' : 'La bibliothèque Humely ne propose aucune page pour l’instant.'}
          action={tab === 'mine' && canCreate ? <Link href="/page-templates/new" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={14} />Créer une page</Link> : undefined}
        />
      )}
      {!isLoading && tabTemplates.length > 0 && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucune page ne correspond à ces filtres.</p>
          <button type="button" onClick={resetFilters} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((template) => (
          <TemplateGalleryCard
            key={template.id}
            template={template}
            subtitle={template.description}
            statusBadge={template.organizationId !== null && !template.isActive ? { label: 'Brouillon', tone: 'draft' } : undefined}
            onPreview={() => openPreview(template)}
            remotePath={`/page-templates/${template.id}/preview`}
            // A visual template opens straight in the Studio; one written in HTML opens its code editor.
            onEdit={template.organizationId !== null && canEdit(template) ? () => router.push(template.editorMode === 'VISUAL' ? `/page-templates/${template.id}/editor` : `/page-templates/${template.id}`) : undefined}
            onRename={template.organizationId !== null && canEdit(template) ? () => setRenaming(template) : undefined}
            onDetails={template.organizationId !== null && canEdit(template) && template.editorMode === 'VISUAL' ? () => router.push(`/page-templates/${template.id}`) : undefined}
            favorite={favorites.ids.has(template.id)}
            onToggleFavorite={() => favorites.toggle(template.id)}
            onDuplicate={canCreate ? () => duplicateMutation.mutate(template.id) : undefined}
            onTranslate={canCreate ? () => setTranslating(template) : undefined}
            onDelete={template.organizationId !== null && canDelete ? () => setDeleting(template) : undefined}
            deleteDisabledReason={typeof template.usageCount === 'number' && template.usageCount > 0 ? `Utilisé par ${template.usageCount} campagne${template.usageCount > 1 ? 's' : ''} — désactivez-la au lieu de la supprimer.` : undefined}
          />
        ))}
      </div>

      <RenameTemplateModal kind="page" template={renaming} onClose={() => setRenaming(null)} />

      <Modal open={previewing !== null} onClose={() => setPreviewing(null)} title={previewing?.name ?? ''} width="xl">
        {previewMutation.isPending ? <div role="status" className="h-80 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement de l’aperçu…</span></div> : <TemplatePreview html={previewHtml} />}
      </Modal>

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
        title="Supprimer cette page ?"
        description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={['Jamais utilisée par une campagne : aucun contenu déjà envoyé n’est concerné.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
