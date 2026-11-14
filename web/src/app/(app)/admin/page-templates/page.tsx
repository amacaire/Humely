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

// `nextPageTemplateId`: the page a visitor reaches after submitting this one (a two-page login journey), set from this screen only.
type PageTemplate = GalleryTemplate & { description: string; nextPageTemplateId?: string | null };


/** What a card says about the journey: the page it hands over to, or the page it is the second of. */
function journeyLabel(template: PageTemplate, all: PageTemplate[], description: string): string {
  const next = template.nextPageTemplateId ? all.find((t) => t.id === template.nextPageTemplateId) : null;
  const first = all.find((t) => t.nextPageTemplateId === template.id);
  const note = next ? `Parcours : puis « ${next.name} »` : first ? `2ᵉ page du parcours « ${first.name} »` : '';
  return [description, note].filter(Boolean).join(' · ');
}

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
  const [nextId, setNextId] = useState('');
  const [linkWarnings, setLinkWarnings] = useState<string[]>([]);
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
    setNextId(template.nextPageTemplateId ?? '');
    setLinkWarnings([]);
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

  // Links this page to the one shown after it (or unlinks it): changes nothing else, and never rewrites the page's HTML.
  const linkMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string | null }) => apiFetch<{ warnings?: string[] }>(`/admin/page-templates/${id}/next-page`, { method: 'PATCH', body: JSON.stringify({ nextPageTemplateId: next }) }),
    onSuccess: (result, { next }) => {
      queryClient.invalidateQueries({ queryKey: ['admin-page-templates'] });
      setLinkWarnings(result.warnings ?? []);
      toast.success(next ? 'Parcours en deux pages enregistré : il s’applique aux campagnes créées à partir de maintenant.' : 'Parcours supprimé : ce template redevient une page unique.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Association impossible'),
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

  // The page that has THIS one as its next page (this one is then a second page), and the pages this one can be linked to.
  // `editing` is the copy taken when the form opened: the link itself is read from the fresh list, so it follows an Apply.
  const current = editing ? templates.find((t) => t.id === editing.id) ?? editing : null;
  const secondOf = editing ? templates.find((t) => t.nextPageTemplateId === editing.id) ?? null : null;
  const secondIds = new Set(templates.map((t) => t.nextPageTemplateId).filter(Boolean));
  const linkable = editing ? templates.filter((t) => t.id !== editing.id && t.isActive && (!t.nextPageTemplateId && !secondIds.has(t.id) || t.id === current?.nextPageTemplateId)) : [];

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
          {editing && (
            <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-white/60 p-4 dark:border-slate-800 dark:bg-slate-900/60">
              <legend className="px-1 text-xs font-semibold text-slate-600 dark:text-slate-400">Parcours en deux pages (facultatif)</legend>
              {secondOf ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">Ce template est la <strong>deuxième page</strong> du parcours de « {secondOf.name} » : c’est lui qui reçoit le mot de passe fictif et déclenche la soumission, puis la page de révélation. Pour le relier autrement, modifiez la première page.</p>
              ) : (
                <>
                  <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">Ce template devient la <strong>première page</strong> (l’adresse e-mail) : une fois son formulaire validé, le visiteur arrive sur la page suivante choisie ici (le mot de passe). Valider celle-ci déclenche la soumission habituelle puis la page de révélation existante. Aucune adresse à écrire : le SaaS relie les pages.</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="Page suivante" value={nextId} onChange={(e) => setNextId(e.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900">
                      <option value="">Aucune : page unique (comportement actuel)</option>
                      {linkable.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <button type="button" onClick={() => linkMutation.mutate({ id: editing.id, next: nextId || null })} disabled={linkMutation.isPending || nextId === (current?.nextPageTemplateId ?? '')} className="h-10 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white disabled:opacity-40">{linkMutation.isPending ? 'Enregistrement…' : 'Appliquer'}</button>
                  </div>
                  {linkWarnings.length > 0 && <ul role="status" className="list-disc space-y-0.5 rounded-lg bg-amber-50 py-2 pl-7 pr-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{linkWarnings.map((w) => <li key={w}>{w}</li>)}</ul>}
                  <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">S’applique aux campagnes créées ensuite ; celles qui existent déjà gardent leurs pages. Sur la deuxième page, l’adresse saisie s’affiche toute seule au-dessus du mot de passe ; pour la placer vous-même, mettez l’attribut <code>data-hx-email</code> sur un élément (un champ reçoit l’adresse comme valeur, tout autre élément comme texte). Le JavaScript saisi dans un template reste retiré à l’enregistrement.</p>
                </>
              )}
            </fieldset>
          )}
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
            subtitle={journeyLabel(template, templates, template.description)}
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
