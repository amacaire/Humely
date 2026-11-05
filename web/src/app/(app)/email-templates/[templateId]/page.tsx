"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Code2, ExternalLink, Eye, LayoutGrid, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { GenerateTemplateDialog } from '../../../../components/assistant/GenerateTemplateDialog';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { emptyDocument, type TemplateBlockDocument } from '../../../../lib/template-blocks';
import { clearDraft } from '../../../../lib/template-draft';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

type EmailTemplate = {
  id: string;
  organizationId: string | null;
  name: string;
  subject: string;
  category: string;
  language: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
  editorMode: 'HTML' | 'VISUAL';
  blocks: TemplateBlockDocument | null;
  isActive: boolean;
};

export default function EditEmailTemplate() {
  const params = useParams<{ templateId: string }>();
  const { data: template, isLoading } = useQuery<EmailTemplate>({ queryKey: ['email-template', params.templateId], queryFn: () => apiFetch(`/email-templates/${params.templateId}`) });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;
  if (!template) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Modèle introuvable.</div>;

  return <TemplateForm key={template.id} templateId={params.templateId} template={template} />;
}

function TemplateForm({ templateId, template }: { templateId: string; template: EmailTemplate }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(template.name);
  const [subject, setSubject] = useState(template.subject);
  const [category, setCategory] = useState(template.category);
  const [language, setLanguage] = useState(template.language);
  const [editorMode, setEditorMode] = useState<'HTML' | 'VISUAL'>(template.editorMode);
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>(template.contentType);
  const [body, setBody] = useState(template.body);
  const [blocks, setBlocks] = useState<TemplateBlockDocument>(template.blocks ?? emptyDocument());
  const [isActive, setIsActive] = useState(template.isActive);
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [error, setError] = useState('');

  const isSystem = template.organizationId === null;

  const previewMutation = useMutation({
    // Same reasoning as page-templates/[templateId]: a read-only system template renders its STORED body
    // (GET .../:id/preview, never re-sanitized) — see EmailTemplatesService.renderPreview.
    mutationFn: () =>
      isSystem
        ? apiFetch<{ html: string; subject?: string }>(`/email-templates/${templateId}/preview`)
        : apiFetch<{ html: string; subject?: string }>('/templates/preview', {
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
      apiFetch(`/email-templates/${templateId}`, {
        method: 'PATCH',
        body: JSON.stringify(
          editorMode === 'VISUAL'
            ? { name, subject, category, language, contentType: 'HTML', editorMode, blocks, isActive }
            : { name, subject, category, language, contentType, editorMode, body, isActive },
        ),
      }),
    onSuccess: () => { clearDraft(`email-template-${templateId}`); toast.success('Modèle mis à jour.'); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/email-templates/${templateId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Modèle supprimé.');
      router.push('/email-templates');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  const hasContent = editorMode === 'VISUAL' ? blocks.blocks.length > 0 : body.trim().length > 0;

  return (
    <div className={`mx-auto space-y-6 ${editorMode === 'VISUAL' ? 'max-w-none' : 'max-w-5xl'}`}>
      <Link href="/email-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux modèles d’e-mails</Link>
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{isSystem ? 'Modèle système (lecture seule)' : 'Modifier le modèle'}</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={isSystem} placeholder="Nom du modèle" className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={isSystem} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} disabled={isSystem} placeholder="Sujet" className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />

        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} disabled={isSystem} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800">
            {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
          </select>
        </div>

        {!isSystem && (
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
        )}

        {!isSystem && editorMode === 'VISUAL' && template.editorMode !== 'VISUAL' && (
          <p className="rounded-lg border border-violet-100 bg-violet-50 p-3 text-xs text-violet-700">Ce template a été importé en code — construire une version visuelle repart d’une page vierge (le code existant reste disponible en repassant sur « Code »).</p>
        )}

        {editorMode === 'VISUAL' && !isSystem ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-10 text-center">
            <LayoutGrid size={28} className="text-violet-500" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">L’éditeur visuel s’ouvre en plein écran, dans un nouvel onglet</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">Il dispose ainsi de tout l’espace nécessaire pour construire votre e-mail. Les modifications y sont enregistrées indépendamment de ce formulaire.</p>
            </div>
            <button type="button" onClick={() => window.open(`/email-templates/${templateId}/editor`, '_blank')} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700">
              <ExternalLink size={15} aria-hidden />Ouvrir l’éditeur visuel
            </button>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">{blocks.blocks.length} bloc{blocks.blocks.length === 1 ? '' : 's'} actuellement enregistré{blocks.blocks.length === 1 ? '' : 's'}.</p>
          </div>
        ) : (
          <textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={isSystem} rows={12} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs disabled:bg-slate-50 dark:disabled:bg-slate-800" />
        )}

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          Variables : <code>{'{{first_name}}'}</code> <code>{'{{last_name}}'}</code> <code>{'{{company_name}}'}</code> <code>{'{{campaign_name}}'}</code> <code>{'{{link}}'}</code> (à mettre dans un <code>href</code> : pointe vers la page de destination choisie pour la campagne, ou la révélation pédagogique si aucune n’est choisie — une URL fixe comme <code>{'https://…'}</code> continue de fonctionner normalement).
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button onClick={() => previewMutation.mutate()} disabled={previewMutation.isPending} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300"><Eye size={15} />Prévisualiser</button>
          {!isSystem && (
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(true)} disabled={deleteMutation.isPending} className="flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 disabled:opacity-40"><Trash2 size={15} />Supprimer</button>
              <button onClick={() => saveMutation.mutate()} disabled={!name.trim() || !subject.trim() || !hasContent || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          )}
        </div>
      </div>

      {previewMutation.isPending && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement de l’aperçu…</p>}
      {preview && !previewMutation.isPending && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <TemplatePreview html={preview.html} subject={preview.subject} />
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
        pending={deleteMutation.isPending}
        title="Supprimer ce modèle ?"
        description={`« ${template.name} »`}
        consequences={['Refusé s’il est utilisé par une campagne : désactivez-le plutôt.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
