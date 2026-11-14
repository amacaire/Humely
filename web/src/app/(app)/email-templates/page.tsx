"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Plus } from 'lucide-react';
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
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Modal } from '../../../components/ui/Modal';

type EmailTemplate = GalleryTemplate & {
  editorMode?: 'HTML' | 'VISUAL';
  subject: string;
  createdBy: string | null;
};

export default function EmailTemplatesLibrary() {
  const router = useRouter();
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const canCreate = hasPermission('templates.create');
  const canDelete = hasPermission('templates.delete');
  const canEditOrg = hasPermission('templates.edit_org');
  const canEditOwn = hasPermission('templates.edit_own');
  const canEdit = (template: EmailTemplate) => canEditOrg || (canEditOwn && template.createdBy === user?.id);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'library'>('mine');
  const [status, setStatus] = useState<'Tous' | 'Actifs' | 'Brouillons'>('Tous');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [language, setLanguage] = useState('Toutes');
  const [sort, setSort] = useState<SortKey>('newest');
  const [previewing, setPreviewing] = useState<EmailTemplate | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewSubject, setPreviewSubject] = useState('');
  const [translating, setTranslating] = useState<EmailTemplate | null>(null);
  const [deleting, setDeleting] = useState<EmailTemplate | null>(null);
  const [renaming, setRenaming] = useState<EmailTemplate | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const favorites = useTemplateFavorites('email');

  const { data: templates = [], isLoading } = useQuery<EmailTemplate[]>({ queryKey: ['email-templates'], queryFn: () => apiFetch('/email-templates') });

  const previewMutation = useMutation({
    // Renders the STORED body (GET .../:id/preview) — never re-sanitized through the draft-content endpoint,
    // which would strip a system template's own <style> (see EmailTemplatesService.renderPreview).
    mutationFn: (template: EmailTemplate) => apiFetch<{ html: string; subject?: string }>(`/email-templates/${template.id}/preview`),
    onSuccess: (result) => { setPreviewHtml(result.html); setPreviewSubject(result.subject ?? ''); },
  });

  function openPreview(template: EmailTemplate) {
    setPreviewing(template);
    setPreviewHtml('');
    previewMutation.mutate(template);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/email-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Modèle supprimé.');
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: ['email-templates'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ name: string }>(`/email-templates/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      toast.success(`Modèle dupliqué en « ${created.name} ».`);
      queryClient.invalidateQueries({ queryKey: ['email-templates'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const translateMutation = useMutation({
    mutationFn: ({ id, language }: { id: string; language: string }) => apiFetch<{ id: string }>(`/email-templates/${id}/translate`, { method: 'POST', body: JSON.stringify({ language }) }),
    onSuccess: (created) => {
      toast.success('Traduction créée — modifiez-la pour y ajouter le texte traduit.');
      queryClient.invalidateQueries({ queryKey: ['email-templates'] });
      setTranslating(null);
      router.push(`/email-templates/${created.id}`);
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
        title="Modèles d’e-mails"
        description="Les e-mails de simulation que vous pouvez utiliser dans une campagne, seuls ou à la place de celui d’un modèle de campagne."
        createHref="/email-templates/new"
        createLabel="Créer un modèle"
        canCreate={canCreate}
        tab={tab}
        onTabChange={setTab}
        mineLabel="Mes modèles"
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
          <p aria-live="polite">{filtered.length} {filtered.length > 1 ? 'modèles' : 'modèle'}{filtered.length < tabTemplates.length ? ` sur ${tabTemplates.length}` : ''}</p>
          {filtered.length < tabTemplates.length && <button type="button" onClick={resetFilters} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button>}
        </div>
      )}
      {!isLoading && tabTemplates.length === 0 && (
        <EmptyState
          icon={Mail}
          title={tab === 'mine' ? 'Aucun modèle pour le moment' : 'Aucun modèle dans la bibliothèque'}
          description={tab === 'mine' ? 'Créez votre premier modèle d’e-mail — utilisable dans vos campagnes de simulation.' : 'La bibliothèque Humely ne propose aucun modèle pour l’instant.'}
          action={tab === 'mine' && canCreate ? <Link href="/email-templates/new" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={14} />Créer un modèle</Link> : undefined}
        />
      )}
      {!isLoading && tabTemplates.length > 0 && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucun modèle ne correspond à ces filtres.</p>
          <button type="button" onClick={resetFilters} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((template) => (
          <TemplateGalleryCard
            key={template.id}
            template={template}
            subtitle={template.subject}
            statusBadge={template.organizationId !== null && !template.isActive ? { label: 'Brouillon', tone: 'draft' } : undefined}
            onPreview={() => openPreview(template)}
            remotePath={`/email-templates/${template.id}/preview`}
            // A visual template opens straight in the Studio; one written in HTML opens its code editor.
            onEdit={template.organizationId !== null && canEdit(template) ? () => router.push(template.editorMode === 'VISUAL' ? `/email-templates/${template.id}/editor` : `/email-templates/${template.id}`) : undefined}
            onRename={template.organizationId !== null && canEdit(template) ? () => setRenaming(template) : undefined}
            onDetails={template.organizationId !== null && canEdit(template) && template.editorMode === 'VISUAL' ? () => router.push(`/email-templates/${template.id}`) : undefined}
            favorite={favorites.ids.has(template.id)}
            onToggleFavorite={() => favorites.toggle(template.id)}
            onDuplicate={canCreate ? () => duplicateMutation.mutate(template.id) : undefined}
            onTranslate={canCreate ? () => setTranslating(template) : undefined}
            onDelete={template.organizationId !== null && canDelete ? () => setDeleting(template) : undefined}
            deleteDisabledReason={typeof template.usageCount === 'number' && template.usageCount > 0 ? `Utilisé par ${template.usageCount} campagne${template.usageCount > 1 ? 's' : ''} — désactivez-le au lieu de le supprimer.` : undefined}
          />
        ))}
      </div>

      <RenameTemplateModal kind="email" template={renaming} onClose={() => setRenaming(null)} />

      <Modal open={previewing !== null} onClose={() => setPreviewing(null)} title={previewing?.name ?? ''} width="xl">
        {previewMutation.isPending ? <div role="status" className="h-80 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement de l’aperçu…</span></div> : <TemplatePreview html={previewHtml} subject={previewSubject} />}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        pending={deleteMutation.isPending}
        title="Supprimer ce modèle ?"
        description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={['Jamais utilisé par une campagne : aucun e-mail déjà envoyé n’est concerné.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />

      <TranslateTemplateModal
        open={translating !== null}
        onClose={() => setTranslating(null)}
        excludeLanguage={translating?.language}
        pending={translateMutation.isPending}
        onPick={(lang) => translating && translateMutation.mutate({ id: translating.id, language: lang })}
      />
    </div>
  );
}
