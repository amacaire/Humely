"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Code2, ExternalLink, Eye, LayoutGrid, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { TemplateVariablesPanel } from '../../../../components/TemplateVariablesPanel';
import { emptyDocument, type TemplateBlockDocument } from '../../../../lib/template-blocks';
import { LANDING_PAGE_VARIABLES } from '../../../../lib/landing-page-variables';
import { useVariableInsertion } from '../../../../lib/insert-variable';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

type PageTemplate = {
  id: string;
  organizationId: string | null;
  name: string;
  description: string;
  category: string;
  language: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
  editorMode: 'HTML' | 'VISUAL';
  blocks: TemplateBlockDocument | null;
  isActive: boolean;
};

export default function EditPageTemplate() {
  const params = useParams<{ templateId: string }>();
  const { data: template, isLoading } = useQuery<PageTemplate>({ queryKey: ['page-template', params.templateId], queryFn: () => apiFetch(`/page-templates/${params.templateId}`) });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;
  if (!template) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Template introuvable.</div>;

  // Keyed so a navigation between two different templates fully remounts the form below
  // with fresh initial state, instead of syncing loaded data into state via an effect.
  return <TemplateForm key={template.id} templateId={params.templateId} template={template} />;
}

function TemplateForm({ templateId, template }: { templateId: string; template: PageTemplate }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description);
  const [category, setCategory] = useState(template.category);
  const [language, setLanguage] = useState(template.language);
  const [editorMode, setEditorMode] = useState<'HTML' | 'VISUAL'>(template.editorMode);
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>(template.contentType);
  const [body, setBody] = useState(template.body);
  // Read-only here: the visual editor itself now lives on its own full-screen page/tab (see the
  // "Éditeur visuel" button below) — this is only what "Enregistrer" resends unchanged alongside
  // any metadata edit, and what the block count below is derived from.
  const [blocks] = useState<TemplateBlockDocument>(template.blocks ?? emptyDocument());
  const [isActive, setIsActive] = useState(template.isActive);
  const [error, setError] = useState('');
  const { ref: bodyRef, insert: insertVariable } = useVariableInsertion(body, setBody);
  // Opened synchronously inside the button's own onClick (see below) — a tab opened only after the preview
  // fetch resolves is a cross-browser-guaranteed popup-block target, since by then it is no longer a direct
  // response to the click that triggered it.
  const previewWindowRef = useRef<Window | null>(null);

  const isSystem = template.organizationId === null;

  const previewMutation = useMutation({
    // A read-only system template is never edited here (all fields are disabled above): render its STORED body
    // (GET .../:id/preview) rather than re-sanitizing through the draft-content endpoint, which would strip a
    // system template's own <style> (see PageTemplatesService.renderPreview). A tenant's own template still goes
    // through the draft endpoint, since its body here may be unsaved edits.
    mutationFn: () =>
      isSystem
        ? apiFetch<{ html: string }>(`/page-templates/${templateId}/preview`)
        : apiFetch<{ html: string }>('/templates/preview', {
            method: 'POST',
            body: JSON.stringify(
              editorMode === 'VISUAL'
                ? { editorMode: 'VISUAL', blocks, templateKind: 'LANDING_PAGE' }
                : { contentType, body, templateKind: 'LANDING_PAGE' },
            ),
          }),
    // Writes straight into the tab already opened at click time — a real, full-size, unconstrained browser tab,
    // not the old scaled-down iframe embedded in this page.
    onSuccess: (result) => {
      const win = previewWindowRef.current;
      if (!win || win.closed) return;
      win.document.open();
      win.document.write(result.html);
      win.document.close();
    },
    onError: (cause) => {
      previewWindowRef.current?.close();
      toast.error(cause instanceof Error ? cause.message : 'Prévisualisation impossible');
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/page-templates/${templateId}`, {
        method: 'PATCH',
        body: JSON.stringify(
          editorMode === 'VISUAL'
            ? { name, description, category, language, contentType: 'HTML', editorMode, blocks, isActive }
            : { name, description, category, language, contentType, editorMode, body, isActive },
        ),
      }),
    onSuccess: () => { toast.success('Template mis à jour.'); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/page-templates/${templateId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Page supprimée.');
      router.push('/page-templates');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  const hasContent = editorMode === 'VISUAL' ? blocks.blocks.length > 0 : body.trim().length > 0;

  return (
    <div className="space-y-6">
      <Link href="/page-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux pages de simulation</Link>
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{isSystem ? 'Template système (lecture seule)' : 'Modifier le template'}</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={isSystem} placeholder="Nom du template" className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={isSystem} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} disabled={isSystem} placeholder="Description" rows={2} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} disabled={isSystem} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800">
            {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
          </select>
        </div>

        {!isSystem && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button onClick={() => { setEditorMode('VISUAL'); window.open(`/page-templates/${templateId}/editor`, '_blank'); }} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${editorMode === 'VISUAL' ? 'bg-violet-600 text-white' : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'}`}><LayoutGrid size={13} />Éditeur visuel</button>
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
        )}

        {!isSystem && editorMode === 'VISUAL' && template.editorMode !== 'VISUAL' && (
          <p className="rounded-lg border border-violet-100 bg-violet-50 p-3 text-xs text-violet-700">Ce template a été importé en code — construire une version visuelle repart d’une page vierge (le code existant reste disponible en repassant sur « Code »).</p>
        )}

        {editorMode === 'VISUAL' && !isSystem ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-10 text-center">
            <LayoutGrid size={28} className="text-violet-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">L’éditeur visuel s’ouvre en plein écran, dans un nouvel onglet</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">Il dispose ainsi de tout l’espace nécessaire pour construire votre page. Les modifications y sont enregistrées indépendamment de ce formulaire.</p>
            </div>
            <button type="button" onClick={() => window.open(`/page-templates/${templateId}/editor`, '_blank')} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700">
              <ExternalLink size={15} aria-hidden />Ouvrir l’éditeur visuel
            </button>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">{blocks.blocks.length} bloc{blocks.blocks.length === 1 ? '' : 's'} actuellement enregistré{blocks.blocks.length === 1 ? '' : 's'}.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
            <textarea ref={bodyRef} value={body} onChange={(e) => setBody(e.target.value)} disabled={isSystem} rows={18} className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs disabled:bg-slate-50 dark:disabled:bg-slate-800" />
            <TemplateVariablesPanel variables={LANDING_PAGE_VARIABLES} onInsert={isSystem ? undefined : insertVariable} />
          </div>
        )}

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button
            onClick={() => {
              const win = window.open('', '_blank');
              if (win) {
                win.document.write('<!doctype html><title>Aperçu…</title><body style="display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;font-family:system-ui,sans-serif;color:#64748b">Chargement de l’aperçu…</body>');
              } else {
                toast.error('Autorisez les fenêtres pop-up pour prévisualiser ce template.');
              }
              previewWindowRef.current = win;
              previewMutation.mutate();
            }}
            disabled={previewMutation.isPending}
            className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300"
          >
            <Eye size={15} />Prévisualiser
          </button>
          {!isSystem && (
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(true)} disabled={deleteMutation.isPending} className="flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 disabled:opacity-40"><Trash2 size={15} />Supprimer</button>
              <button onClick={() => saveMutation.mutate()} disabled={!name.trim() || !hasContent || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
        pending={deleteMutation.isPending}
        title="Supprimer cette page ?"
        description={`« ${template.name} »`}
        consequences={['Refusé si elle est utilisée par une campagne : désactivez-la plutôt.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
