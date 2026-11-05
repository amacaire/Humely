"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Code2, ExternalLink, Eye, LayoutGrid, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { GenerateTemplateDialog } from '../../../../components/assistant/GenerateTemplateDialog';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { TemplateVariablesPanel, type TemplateVariable } from '../../../../components/TemplateVariablesPanel';
import { emptyDocument, type TemplateBlockDocument } from '../../../../lib/template-blocks';
import { clearDraft } from '../../../../lib/template-draft';
import { useVariableInsertion } from '../../../../lib/insert-variable';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

// Same set as /admin/email-templates's own VARIABLES — see its comment: the one entry a landing page's
// own set doesn't have is `link`, since inside an e-mail it's the only place `{{link}}` means anything.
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

export default function NewEmailTemplate() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [subject, setSubject] = useState('');
  const [subjectTouched, setSubjectTouched] = useState(false);
  const [category, setCategory] = useState('Général');
  const [language, setLanguage] = useState('fr');
  const [editorMode, setEditorMode] = useState<'HTML' | 'VISUAL'>('VISUAL');
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  const [blocks, setBlocks] = useState<TemplateBlockDocument>(emptyDocument());
  const [isActive, setIsActive] = useState(true);
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [error, setError] = useState('');
  const { ref: bodyRef, insert: insertVariable } = useVariableInsertion(body, setBody);

  const previewMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ html: string; subject?: string }>('/templates/preview', {
        method: 'POST',
        body: JSON.stringify(
          editorMode === 'VISUAL'
            ? { editorMode: 'VISUAL', blocks, subject, templateKind: 'EMAIL' }
            : { contentType, body, subject, templateKind: 'EMAIL' },
        ),
      }),
    onSuccess: setPreview,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string; name: string }>('/email-templates', {
        method: 'POST',
        body: JSON.stringify(
          editorMode === 'VISUAL'
            ? { name, subject, category, language, contentType: 'HTML', editorMode, blocks, isActive }
            : { name, subject, category, language, contentType, editorMode, body, isActive },
        ),
      }),
    onSuccess: (created) => {
      clearDraft('email-template-new');
      toast.success(`Modèle « ${created.name} » créé.`);
      router.push('/email-templates');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  // Creates the draft right away (an empty or AI-generated set of blocks is fine — the template has
  // to exist with a real id before its own full-screen editor page can load it), then opens that
  // editor in a new tab exactly like the one on the edit page, and moves this tab onto the now-real
  // edit page so navigating back/forward lands on a real resource instead of a stale "new" form.
  const createAndOpenEditor = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string; name: string }>('/email-templates', {
        method: 'POST',
        body: JSON.stringify({ name, subject, category, language, contentType: 'HTML', editorMode: 'VISUAL', blocks, isActive }),
      }),
    onSuccess: (created) => {
      clearDraft('email-template-new');
      window.open(`/email-templates/${created.id}/editor`, '_blank');
      router.replace(`/email-templates/${created.id}`);
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const nameError = nameTouched && !name.trim() ? 'Le nom est obligatoire.' : null;
  const subjectError = subjectTouched && !subject.trim() ? 'Le sujet est obligatoire.' : null;
  const hasContent = editorMode === 'VISUAL' ? blocks.blocks.length > 0 : body.trim().length > 0;
  const canSubmit = name.trim().length > 0 && subject.trim().length > 0 && hasContent && !saveMutation.isPending;

  return (
    <div className="mx-auto max-w-none space-y-6">
      <Link href="/email-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux modèles d’e-mails</Link>
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Nouveau modèle d’e-mail</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setNameTouched(true)}
              placeholder="Nom du modèle *"
              className={`h-11 w-full rounded-lg border px-3 text-sm ${nameError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'}`}
            />
            {nameError && <p className="mt-1 text-xs text-rose-600">{nameError}</p>}
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            onBlur={() => setSubjectTouched(true)}
            placeholder="Sujet de l'e-mail *"
            className={`h-11 w-full rounded-lg border px-3 text-sm ${subjectError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'}`}
          />
          {subjectError && <p className="mt-1 text-xs text-rose-600">{subjectError}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
            {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button onClick={() => setEditorMode('VISUAL')} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${editorMode === 'VISUAL' ? 'bg-violet-600 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}><LayoutGrid size={13} />Éditeur visuel</button>
            <button onClick={() => setEditorMode('HTML')} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${editorMode === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}><Code2 size={13} />Code</button>
            {editorMode === 'HTML' && (
              <button onClick={() => setContentType(contentType === 'HTML' ? 'PLAINTEXT' : 'HTML')} className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400">
                {contentType === 'HTML' ? 'Passer en texte brut' : 'Passer en HTML'}
              </button>
            )}
            <GenerateTemplateDialog
              kind="EMAIL"
              onGenerated={(result) => {
                setBlocks(result.blocks);
                setEditorMode('VISUAL');
                if (!name.trim()) setName(result.name);
                if (!subject.trim()) setSubject(result.subject);
              }}
            />
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
            <button onClick={() => setIsActive(false)} className={`rounded-md px-3 py-1 text-xs font-semibold ${!isActive ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Brouillon</button>
            <button onClick={() => setIsActive(true)} className={`rounded-md px-3 py-1 text-xs font-semibold ${isActive ? 'bg-emerald-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Actif</button>
          </div>
        </div>

        {editorMode === 'VISUAL' ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-10 text-center">
            <LayoutGrid size={28} className="text-violet-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">L’éditeur visuel s’ouvre en plein écran, dans un nouvel onglet</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">Le modèle est d’abord créé comme brouillon, puis l’éditeur s’ouvre avec tout l’espace nécessaire pour le construire.</p>
            </div>
            <button
              type="button"
              onClick={() => { setNameTouched(true); setSubjectTouched(true); if (name.trim() && subject.trim()) createAndOpenEditor.mutate(); }}
              disabled={!name.trim() || !subject.trim() || createAndOpenEditor.isPending}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-40"
            >
              <ExternalLink size={15} aria-hidden />{createAndOpenEditor.isPending ? 'Création…' : 'Ouvrir l’éditeur visuel'}
            </button>
            {(!name.trim() || !subject.trim()) && <p className="text-[11px] text-rose-500">Entrez d’abord le nom du modèle et le sujet de l’e-mail ci-dessus.</p>}
            {blocks.blocks.length > 0 && <p className="text-[11px] text-slate-400 dark:text-slate-500">{blocks.blocks.length} bloc{blocks.blocks.length === 1 ? '' : 's'} déjà préparé{blocks.blocks.length === 1 ? '' : 's'} (via « Générer avec l’IA »).</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
            <textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Contenu de l'e-mail… utilisez {{link}} dans un href pour pointer vers la page de destination de la campagne"
              rows={12}
              className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs"
            />
            <TemplateVariablesPanel variables={VARIABLES} onInsert={insertVariable} />
          </div>
        )}

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          {editorMode === 'VISUAL' && <>Variables : <code>{'{{first_name}}'}</code> <code>{'{{last_name}}'}</code> <code>{'{{company_name}}'}</code> <code>{'{{campaign_name}}'}</code> <code>{'{{link}}'}</code> (à mettre dans un <code>href</code> : pointe vers la page de destination choisie pour la campagne, ou la révélation pédagogique si aucune n’est choisie — une URL fixe comme <code>{'https://…'}</code> continue de fonctionner normalement). </>}
          {editorMode === 'HTML' && <>Un bloc <code>{'<style>'}</code> est autorisé : ses règles sont automatiquement converties en styles en ligne pour rester compatibles avec les clients de messagerie (Gmail, Outlook…), qui ignorent souvent <code>{'<style>'}</code> directement.</>}
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button onClick={() => previewMutation.mutate()} disabled={!hasContent || previewMutation.isPending} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"><Eye size={15} />Prévisualiser</button>
          <button onClick={() => { setNameTouched(true); setSubjectTouched(true); if (canSubmit) saveMutation.mutate(); }} disabled={!canSubmit} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Création…' : 'Créer le modèle'}</button>
        </div>
      </div>

      {previewMutation.isPending && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement de l’aperçu…</p>}
      {preview && !previewMutation.isPending && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <TemplatePreview html={preview.html} subject={preview.subject} />
        </div>
      )}
    </div>
  );
}
