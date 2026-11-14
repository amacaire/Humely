"use client";

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Code2, Eye, LayoutGrid, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { Suspense } from 'react';
import { NewTemplateStart } from '../../../../components/studio/NewTemplateStart';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { TemplateVariablesPanel, type TemplateVariable } from '../../../../components/TemplateVariablesPanel';
import { emptyDocument, type TemplateBlockDocument } from '../../../../lib/template-blocks';
import { clearDraft } from '../../../../lib/template-draft';
import { useVariableInsertion } from '../../../../lib/insert-variable';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

// Same set (and the same reasoning — no `{{link}}`, a landing page IS the destination) as the one already
// used on the edit page (page-templates/[templateId]/page.tsx) — see its own comment for the source.
const VARIABLES: TemplateVariable[] = [
  { token: 'first_name', label: 'Prénom de l’employé', sample: 'Jean' },
  { token: 'last_name', label: 'Nom de famille de l’employé', sample: 'Dupont' },
  { token: 'email', label: 'Adresse e-mail de l’employé', sample: 'jean.dupont@exemple.fr' },
  { token: 'company_name', label: 'Nom de l’organisation', sample: 'Exemple SARL' },
  { token: 'campaign_name', label: 'Nom de la campagne', sample: 'Campagne de sensibilisation' },
  { token: 'campaign_date', label: 'Date de lancement de la campagne, en toutes lettres', sample: '12 septembre 2026' },
  { token: 'date', label: 'Date du jour — toujours actualisée au moment de l’ouverture, contrairement à campaign_date qui reste figée à la date de lancement', sample: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) },
  { token: 'date_time', label: 'Date et heure exactes du moment de l’ouverture — comme date, plus l’heure précise', sample: `${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` },
];

function CodeTemplateForm() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Général');
  const [language, setLanguage] = useState('fr');
  const [editorMode, setEditorMode] = useState<'HTML' | 'VISUAL'>('HTML');
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  // The visual editor has its own start screen; this form only writes HTML, so the (empty) document below is never sent.
  const blocks: TemplateBlockDocument = emptyDocument();
  const [isActive, setIsActive] = useState(true);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { ref: bodyRef, insert: insertVariable } = useVariableInsertion(body, setBody);

  const previewMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ html: string }>('/templates/preview', {
        method: 'POST',
        body: JSON.stringify(
          editorMode === 'VISUAL'
            ? { editorMode: 'VISUAL', blocks, templateKind: 'LANDING_PAGE' }
            : { contentType, body, templateKind: 'LANDING_PAGE' },
        ),
      }),
    onSuccess: (result) => setPreviewHtml(result.html),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string; name: string }>('/page-templates', {
        method: 'POST',
        body: JSON.stringify(
          editorMode === 'VISUAL'
            ? { name, description, category, language, contentType: 'HTML', editorMode, blocks, isActive }
            : { name, description, category, language, contentType, editorMode, body, isActive },
        ),
      }),
    onSuccess: (created) => {
      clearDraft('page-template-new');
      toast.success(`Template « ${created.name} » créé.`);
      router.push('/page-templates');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const nameError = nameTouched && !name.trim() ? 'Le nom est obligatoire.' : null;
  const hasContent = editorMode === 'VISUAL' ? blocks.blocks.length > 0 : body.trim().length > 0;
  const canSubmit = name.trim().length > 0 && hasContent && !saveMutation.isPending;

  return (
    <div className="mx-auto max-w-none space-y-6">
      <Link href="/page-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux pages de simulation</Link>
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Nouveau template de page</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setNameTouched(true)}
              placeholder="Nom du template *"
              className={`h-11 w-full rounded-lg border px-3 text-sm ${nameError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'}`}
            />
            {nameError && <p className="mt-1 text-xs text-rose-600">{nameError}</p>}
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (visible dans la bibliothèque)" rows={2} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
            {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button onClick={() => router.push('/page-templates/new')} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${editorMode === 'VISUAL' ? 'bg-violet-600 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}><LayoutGrid size={13} />Éditeur visuel</button>
            <button onClick={() => setEditorMode('HTML')} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${editorMode === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}><Code2 size={13} />Code</button>
            {editorMode === 'HTML' && (
              <button onClick={() => setContentType(contentType === 'HTML' ? 'PLAINTEXT' : 'HTML')} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                {contentType === 'HTML' ? 'Passer en texte brut' : 'Passer en HTML'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
            <button onClick={() => setIsActive(false)} className={`rounded-md px-3 py-1 text-xs font-semibold ${!isActive ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Brouillon</button>
            <button onClick={() => setIsActive(true)} className={`rounded-md px-3 py-1 text-xs font-semibold ${isActive ? 'bg-emerald-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Actif</button>
          </div>
        </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
            <textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={contentType === 'HTML' ? '<div>Contenu de la page…</div>' : 'Contenu texte de la page…'}
              rows={14}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs"
            />
            <TemplateVariablesPanel variables={VARIABLES} onInsert={insertVariable} />
          </div>

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          {editorMode === 'VISUAL' && <>Variables disponibles : <code>{'{{first_name}}'}</code> <code>{'{{last_name}}'}</code> <code>{'{{company_name}}'}</code> <code>{'{{campaign_name}}'}</code>. </>}
          Les formulaires sont automatiquement neutralisés : aucune donnée saisie n’est jamais collectée.
          {editorMode === 'HTML' && <> Un bloc <code>{'<style>'}</code> est autorisé et s’affiche tel quel (la page est servie dans un vrai navigateur).</>}
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button onClick={() => previewMutation.mutate()} disabled={!hasContent || previewMutation.isPending} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"><Eye size={15} />Prévisualiser</button>
          <button onClick={() => { setNameTouched(true); if (canSubmit) saveMutation.mutate(); }} disabled={!canSubmit} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Création…' : 'Créer le template'}</button>
        </div>
      </div>

      {previewMutation.isPending && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement de l’aperçu…</p>}
      {previewHtml !== null && !previewMutation.isPending && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <TemplatePreview html={previewHtml} />
        </div>
      )}
    </div>
  );
}

/** Default: the visual start screen (pick a layout, land in the Studio). `?mode=code` keeps the hand-written HTML form, as an advanced path. */
function Switch() {
  const code = useSearchParams().get('mode') === 'code';
  return code ? <CodeTemplateForm /> : <NewTemplateStart kind="page" />;
}

export default function NewPageTemplate() {
  return <Suspense fallback={null}><Switch /></Suspense>;
}
