"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, Send } from 'lucide-react';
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
import { TemplateVariablesPanel, type TemplateVariable } from '../../../../components/TemplateVariablesPanel';
import { TranslateTemplateModal } from '../../../../components/TranslateTemplateModal';
import { useVariableInsertion } from '../../../../lib/insert-variable';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

// What an e-mail actually receives at send time (CampaignQueueService's own `variables` object) — the one
// extra entry over the landing-page set (see page-templates/[templateId]'s own VARIABLES) is `link`: inside
// an e-mail it's the only place `{{link}}` means anything, since a landing page already IS the destination.
const VARIABLES: TemplateVariable[] = [
  { token: 'first_name', label: 'Prénom de l’employé', sample: 'Jean' },
  { token: 'last_name', label: 'Nom de famille de l’employé', sample: 'Dupont' },
  { token: 'email', label: 'Adresse e-mail de l’employé', sample: 'jean.dupont@exemple.fr' },
  { token: 'company_name', label: 'Nom de l’organisation', sample: 'Exemple SARL' },
  { token: 'campaign_name', label: 'Nom de la campagne', sample: 'Campagne de sensibilisation' },
  { token: 'campaign_date', label: 'Date de lancement de la campagne, en toutes lettres', sample: '12 septembre 2026' },
  { token: 'date', label: 'Date du jour — toujours actualisée au moment de l’ouverture, contrairement à campaign_date qui reste figée à la date de lancement', sample: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) },
  { token: 'date_time', label: 'Date et heure exactes du moment de l’ouverture — comme date, plus l’heure précise', sample: `${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` },
  { token: 'link', label: 'Lien de clic de la campagne — à utiliser sur un bouton ou un lien', sample: 'https://app.humely.fr/t/…' },
];

type EmailTemplate = GalleryTemplate & { subject: string };

export default function AdminEmailTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();

  // Temporary: a one-click "see it in a real inbox" check for whoever is reviewing these system templates —
  // remembered locally so after typing it once, every card is really just one click (see the page's own
  // "Envoyer un test à" field). Remove this block and the send-test button below once no longer needed.
  const [testTo, setTestTo] = useState(() => (typeof window !== 'undefined' ? window.localStorage.getItem('admin-email-template-test-to') ?? '' : ''));
  useEffect(() => {
    try { window.localStorage.setItem('admin-email-template-test-to', testTo); } catch { /* best-effort */ }
  }, [testTo]);
  const sendTestMutation = useMutation({
    mutationFn: (templateId: string) => apiFetch(`/admin/email-templates/${templateId}/send-test`, { method: 'POST', body: JSON.stringify({ to: testTo }) }),
    onSuccess: () => toast.success(`E-mail envoyé à ${testTo}.`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Envoi impossible'),
  });

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EmailTemplate | null>(null);
  const [previewing, setPreviewing] = useState<EmailTemplate | null>(null);
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [translating, setTranslating] = useState<EmailTemplate | null>(null);
  const [deleting, setDeleting] = useState<EmailTemplate | null>(null);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Général');
  const [templateLanguage, setTemplateLanguage] = useState('fr');
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const { ref: bodyRef, insert: insertVariable } = useVariableInsertion(body, setBody);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('Toutes');
  const [filterLanguage, setFilterLanguage] = useState('Toutes');
  const [sort, setSort] = useState<SortKey>('newest');

  const { data: templates = [], isLoading } = useQuery<EmailTemplate[]>({ queryKey: ['admin-email-templates'], queryFn: () => apiFetch('/admin/email-templates') });

  // Deep link from elsewhere (the scenario editor's "Modifier le modèle") — opens straight into that template's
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
    // which would strip a system template's own <style> (see EmailTemplatesService.renderPreview).
    mutationFn: (template: EmailTemplate) => apiFetch<{ html: string; subject?: string }>(`/admin/email-templates/${template.id}/preview`),
    onSuccess: setPreview,
  });

  function openPreview(template: EmailTemplate) {
    setPreviewing(template);
    setPreview(null);
    previewMutation.mutate(template);
  }

  function startEdit(template: EmailTemplate) {
    setEditing(template);
    setShowForm(true);
    setName(template.name);
    setSubject(template.subject);
    setCategory(template.category);
    setTemplateLanguage(template.language);
    setContentType(template.contentType);
    setBody(template.body);
  }

  function startCreate() {
    setEditing(null);
    setShowForm(true);
    setName(''); setSubject(''); setCategory('Général'); setTemplateLanguage('fr'); setContentType('HTML'); setBody('');
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { name, subject, category, contentType, body, language: templateLanguage };
      return editing
        ? apiFetch(`/admin/email-templates/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : apiFetch('/admin/email-templates', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] });
      setShowForm(false);
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => apiFetch(`/admin/email-templates/${id}/active`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/email-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] });
      setDeleting(null);
      toast.success('Modèle système supprimé.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  const translateMutation = useMutation({
    mutationFn: ({ id, language }: { id: string; language: string }) => apiFetch<EmailTemplate>(`/admin/email-templates/${id}/translate`, { method: 'POST', body: JSON.stringify({ language }) }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] });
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
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Modèles d’e-mails — bibliothèque système</h2>
        <button onClick={startCreate} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} />Créer un modèle</button>
      </header>

      {/* Temporary — see the "Envoyer un test" button on each card below and its own doc comment above. */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-violet-200 bg-violet-50/50 dark:bg-violet-500/10 px-4 py-2.5">
        <Send size={14} className="shrink-0 text-violet-600" aria-hidden />
        <label htmlFor="test-recipient" className="text-xs font-semibold text-violet-700 dark:text-violet-300">Envoyer les tests à</label>
        <input id="test-recipient" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="vous@exemple.fr" className="h-8 min-w-[220px] flex-1 rounded-lg border border-violet-200 dark:border-violet-800 bg-white dark:bg-slate-900 px-2.5 text-xs" />
        <span className="text-[11px] text-violet-500 dark:text-violet-400">— puis cliquez « Envoyer un test » sur un modèle pour voir son rendu dans une vraie boîte mail.</span>
      </div>

      {showForm && (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{editing ? 'Modifier le modèle' : 'Nouveau modèle système'}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Sujet" className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
            <select value={templateLanguage} onChange={(e) => setTemplateLanguage(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setContentType('HTML')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>HTML</button>
            <button onClick={() => setContentType('PLAINTEXT')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'PLAINTEXT' ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}>Texte brut</button>
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
            <textarea ref={bodyRef} value={body} onChange={(e) => setBody(e.target.value)} rows={14} className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs" />
            <TemplateVariablesPanel variables={VARIABLES} onInsert={insertVariable} />
          </div>
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400">Annuler</button>
            <button onClick={() => saveMutation.mutate()} disabled={!name || !subject || !body || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((template) => (
          <TemplateGalleryCard
            key={template.id}
            template={template}
            subtitle={template.subject}
            statusBadge={{ label: template.isActive ? 'Actif' : 'Inactif', tone: template.isActive ? 'active' : 'inactive' }}
            onPreview={() => openPreview(template)}
            remotePath={`/admin/email-templates/${template.id}/preview`}
            onEdit={() => startEdit(template)}
            onTranslate={() => setTranslating(template)}
            onToggleActive={() => toggleActiveMutation.mutate({ id: template.id, isActive: !template.isActive })}
            onDelete={() => setDeleting(template)}
            extra={
              <button
                onClick={() => (testTo.trim() ? sendTestMutation.mutate(template.id) : toast.error('Renseignez d’abord une adresse dans « Envoyer les tests à ».'))}
                disabled={sendTestMutation.isPending && sendTestMutation.variables === template.id}
                title="Envoyer un test par e-mail"
                className="flex items-center gap-1 rounded-lg border border-violet-200 dark:border-violet-800 px-2.5 py-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-500/15 disabled:opacity-40"
              >
                <Send size={12} />{sendTestMutation.isPending && sendTestMutation.variables === template.id ? 'Envoi…' : 'Envoyer un test'}
              </button>
            }
          />
        ))}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        pending={deleteMutation.isPending}
        title="Supprimer ce modèle système ?"
        description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={['Il disparaît de la bibliothèque Humely de toutes les organisations.', 'Refusé s’il est encore utilisé par une campagne ou un scénario : désactivez-le plutôt.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />

      {previewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPreviewing(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">{previewing.name}</h3>
              <button onClick={() => setPreviewing(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">✕</button>
            </div>
            {previewMutation.isPending || !preview ? <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p> : <TemplatePreview html={preview.html} subject={preview.subject} />}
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
