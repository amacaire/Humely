"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { sortTemplates } from '../../../../lib/template-sort';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { TemplateGalleryCard, type GalleryTemplate } from '../../../../components/TemplateGalleryCard';
import { TemplateGalleryFilters, type SortKey } from '../../../../components/TemplateGalleryFilters';
import { TranslateTemplateModal } from '../../../../components/TranslateTemplateModal';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

type PageTemplate = GalleryTemplate & { description: string };

export default function AdminPageTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PageTemplate | null>(null);
  const [previewing, setPreviewing] = useState<PageTemplate | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [translating, setTranslating] = useState<PageTemplate | null>(null);
  const toast = useToast();
  const [deleting, setDeleting] = useState<PageTemplate | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Général');
  const [templateLanguage, setTemplateLanguage] = useState('fr');
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('Toutes');
  const [filterLanguage, setFilterLanguage] = useState('Toutes');
  const [sort, setSort] = useState<SortKey>('newest');

  const { data: templates = [], isLoading } = useQuery<PageTemplate[]>({ queryKey: ['admin-page-templates'], queryFn: () => apiFetch('/admin/page-templates') });

  // Deep link from elsewhere (the scenario editor's "Modifier cette page") — opens straight into that template's
  // own edit form instead of landing on the bare list. Only ever acted on once: closing the form afterward (or
  // picking a different template to edit) must never be overridden by the URL param still sitting there.
  const editParam = useSearchParams().get('edit');
  const appliedEditParam = useRef<string | null>(null);
  useEffect(() => {
    if (!editParam || editParam === appliedEditParam.current) return;
    const target = templates.find((t) => t.id === editParam);
    if (!target) return;
    appliedEditParam.current = editParam;
    startEdit(target);
  }, [editParam, templates]);

  const previewMutation = useMutation({
    // Renders the STORED body (GET .../:id/preview) — never re-sanitized through the draft-content endpoint,
    // which would strip a system template's own <style> (see PageTemplatesService.renderPreview).
    mutationFn: (template: PageTemplate) => apiFetch<{ html: string }>(`/admin/page-templates/${template.id}/preview`),
    onSuccess: (result) => setPreviewHtml(result.html),
  });

  function openPreview(template: PageTemplate) {
    setPreviewing(template);
    setPreviewHtml('');
    previewMutation.mutate(template);
  }

  function startEdit(template: PageTemplate) {
    setEditing(template);
    setShowForm(true);
    setName(template.name);
    setDescription(template.description);
    setCategory(template.category);
    setTemplateLanguage(template.language);
    setContentType(template.contentType);
    setBody(template.body);
  }

  function startCreate() {
    setEditing(null);
    setShowForm(true);
    setName(''); setDescription(''); setCategory('Général'); setTemplateLanguage('fr'); setContentType('HTML'); setBody('');
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { name, description, category, contentType, body, language: templateLanguage };
      return editing
        ? apiFetch(`/admin/page-templates/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : apiFetch('/admin/page-templates', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-page-templates'] });
      setShowForm(false);
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => apiFetch(`/admin/page-templates/${id}/active`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-page-templates'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/page-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-page-templates'] });
      setDeleting(null);
      toast.success('Modèle système supprimé.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  const translateMutation = useMutation({
    mutationFn: ({ id, language }: { id: string; language: string }) => apiFetch<PageTemplate>(`/admin/page-templates/${id}/translate`, { method: 'POST', body: JSON.stringify({ language }) }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['admin-page-templates'] });
      setTranslating(null);
      startEdit(created);
    },
  });

  const categories = useMemo(() => Array.from(new Set(templates.map((t) => t.category))).sort(), [templates]);
  const languages = useMemo(() => Array.from(new Set(templates.map((t) => t.language))).sort(), [templates]);
  const filtered = useMemo(() => {
    const byFilters = templates
      .filter((t) => filterCategory === 'Toutes' || t.category === filterCategory)
      .filter((t) => filterLanguage === 'Toutes' || t.language === filterLanguage)
      .filter((t) => t.name.toLowerCase().includes(search.toLowerCase()));
    return sortTemplates(byFilters, sort);
  }, [templates, filterCategory, filterLanguage, search, sort]);

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à l’administration</Link>
      <header className="flex items-end justify-between">
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Pages de simulation — bibliothèque système</h2>
        <button onClick={startCreate} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} />Créer un template</button>
      </header>

      {showForm && (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{editing ? 'Modifier le template' : 'Nouveau template système'}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm sm:col-span-2" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
            <select value={templateLanguage} onChange={(e) => setTemplateLanguage(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
            </select>
          </div>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" rows={2} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
          <div className="flex gap-2">
            <button onClick={() => setContentType('HTML')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>HTML</button>
            <button onClick={() => setContentType('PLAINTEXT')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'PLAINTEXT' ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>Texte brut</button>
          </div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs" />
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400">Annuler</button>
            <button onClick={() => saveMutation.mutate()} disabled={!name || !body || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </div>
      )}

      <TemplateGalleryFilters
        search={search} onSearchChange={setSearch}
        categories={categories} category={filterCategory} onCategoryChange={setFilterCategory}
        languages={languages} language={filterLanguage} onLanguageChange={setFilterLanguage}
        sort={sort} onSortChange={setSort}
      />

      {isLoading && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((template) => (
          <TemplateGalleryCard
            key={template.id}
            template={template}
            subtitle={template.description}
            statusBadge={{ label: template.isActive ? 'Actif' : 'Inactif', tone: template.isActive ? 'active' : 'inactive' }}
            onPreview={() => openPreview(template)}
            remotePath={`/admin/page-templates/${template.id}/preview`}
            onEdit={() => startEdit(template)}
            onTranslate={() => setTranslating(template)}
            onToggleActive={() => toggleActiveMutation.mutate({ id: template.id, isActive: !template.isActive })}
            onDelete={() => setDeleting(template)}
          />
        ))}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        pending={deleteMutation.isPending}
        title="Supprimer cette page système ?"
        description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={['Elle disparaît de la bibliothèque Humely de toutes les organisations.', 'Refusé si elle est encore utilisée par une campagne ou un scénario : désactivez-la plutôt.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />

      {previewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPreviewing(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">{previewing.name}</h3>
              <button onClick={() => setPreviewing(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">✕</button>
            </div>
            {previewMutation.isPending ? <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p> : <TemplatePreview html={previewHtml} />}
          </div>
        </div>
      )}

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
