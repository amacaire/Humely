"use client";

import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Braces, Check, Copy, Eye } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useRequireAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { emptyDocument, type TemplateBlockDocument } from '../../../../lib/template-blocks';
import { clearDraft } from '../../../../lib/template-draft';

// See the identical note in page-templates/[templateId]/editor/page.tsx: @dnd-kit's internal ids
// aren't SSR-safe, and a drag-and-drop editor has no reason to be server-rendered in the first place.
const BlockEditor = dynamic(() => import('../../../../components/template-builder/BlockEditor').then((m) => m.BlockEditor), {
  ssr: false,
  loading: () => <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm text-slate-400 dark:text-slate-500">Chargement de l’éditeur…</div>,
});

// Same set as email-templates/new's own VARIABLES — see its comment for the source.
const EMAIL_VARIABLES: { token: string; label: string }[] = [
  { token: 'first_name', label: 'Prénom de l’employé' },
  { token: 'last_name', label: 'Nom de famille de l’employé' },
  { token: 'email', label: 'Adresse e-mail de l’employé' },
  { token: 'company_name', label: 'Nom de l’organisation' },
  { token: 'campaign_name', label: 'Nom de la campagne' },
  { token: 'campaign_date', label: 'Date de lancement de la campagne, en toutes lettres' },
  { token: 'date', label: 'Date du jour — toujours actualisée au moment de l’ouverture' },
  { token: 'date_time', label: 'Date et heure exactes du moment de l’ouverture' },
  { token: 'link', label: 'Lien de clic de la campagne — à mettre dans un href' },
];

type EmailTemplate = {
  id: string;
  organizationId: string | null;
  name: string;
  subject: string;
  category: string;
  language: string;
  isActive: boolean;
  blocks: TemplateBlockDocument | null;
};

/**
 * Deliberately outside the (app) route group — no sidebar, no app header, no max-width shell —
 * opened in its own browser tab from the "Éditeur visuel" button on /email-templates/[templateId]
 * (and, for a brand new template, right after its draft is created on /email-templates/new). Mirrors
 * page-templates/[templateId]/editor/page.tsx exactly — see its own comment for the reasoning.
 */
export default function EmailTemplateFullScreenEditor() {
  const ready = useRequireAuth();
  const params = useParams<{ templateId: string }>();
  const { data: template, isLoading, error } = useQuery<EmailTemplate>({
    queryKey: ['email-template', params.templateId],
    queryFn: () => apiFetch(`/email-templates/${params.templateId}`),
    enabled: ready,
  });

  if (!ready) return null;
  if (isLoading) return <Shell><p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p></Shell>;
  if (error || !template) return <Shell><p className="text-sm text-rose-600">Modèle introuvable.</p></Shell>;
  if (template.organizationId === null) return <Shell><p className="text-sm text-rose-600">Ce modèle système est en lecture seule : l’éditeur visuel plein écran n’est disponible que pour vos propres modèles.</p></Shell>;

  // Keyed so a never-expected templateId change (opening this exact URL for a different id) fully
  // remounts with fresh local state, instead of syncing loaded data into state via an effect.
  return <Editor key={template.id} templateId={params.templateId} template={template} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
      {children}
    </div>
  );
}

/** Lives in the header, not below the canvas: an e-mail has no single field to "insert" a token into
 * (unlike the Code editor's one textarea) — click-to-copy, then paste it into whichever block's text
 * you're editing. Out of the way until opened, so the editor below keeps the full viewport. */
function VariablesMenu() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(`{{${token}}}`);
      setCopied(token);
      setTimeout(() => setCopied((t) => (t === token ? null : t)), 1500);
    } catch { /* clipboard unavailable — the token is still visible to copy by hand */ }
  }

  return (
    <div ref={rootRef} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">
        <Braces size={14} aria-hidden />Variables
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1.5 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <p className="px-2 py-1 text-[11px] text-slate-400 dark:text-slate-500">Cliquez pour copier, puis collez-le dans le texte d’un bloc.</p>
          <ul className="max-h-80 overflow-y-auto">
            {EMAIL_VARIABLES.map((v) => (
              <li key={v.token}>
                <button type="button" onClick={() => void copy(v.token)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800">
                  <span className="min-w-0">
                    <code className="block text-xs font-semibold text-violet-700 dark:text-violet-400">{'{{' + v.token + '}}'}</code>
                    <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">{v.label}</span>
                  </span>
                  {copied === v.token ? <Check size={14} className="shrink-0 text-emerald-600" aria-hidden /> : <Copy size={14} className="shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Editor({ templateId, template }: { templateId: string; template: EmailTemplate }) {
  const router = useRouter();
  const toast = useToast();
  // Lazy initializer, read straight from `template` — deliberately NOT re-synced on a later refetch
  // (window focus, etc.): a background refresh must never clobber work in progress in this editor.
  const [blocks, setBlocks] = useState<TemplateBlockDocument>(() => template.blocks ?? emptyDocument());

  useEffect(() => { document.title = `Éditeur visuel — ${template.name}`; }, [template.name]);

  // Opened synchronously inside the button's own onClick (see below) — a tab opened only after the preview
  // fetch resolves is a cross-browser-guaranteed popup-block target, since by then it is no longer a direct
  // response to the click that triggered it. Same pattern as the main template page's own preview button.
  const previewWindowRef = useRef<Window | null>(null);
  const preview = useMutation({
    mutationFn: () => apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks, subject: template.subject, templateKind: 'EMAIL' }) }),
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

  const save = useMutation({
    // name/subject/category/language/isActive are read live from `template` (not frozen local
    // state): they aren't editable here, so always resending the organization tab's latest saved
    // values — rather than whatever this tab happened to load with — is what actually avoids
    // clobbering a concurrent edit made there, not the other way around.
    mutationFn: () => apiFetch(`/email-templates/${templateId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: template.name, subject: template.subject, category: template.category, language: template.language, contentType: 'HTML', editorMode: 'VISUAL', blocks, isActive: template.isActive }),
    }),
    onSuccess: () => { clearDraft(`email-template-${templateId}`); toast.success('Modèle enregistré.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  return (
    <div className="flex h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            // window.close() only works on a tab the script itself opened (the normal case: the
            // "Éditeur visuel" button on the template page). Opened directly instead (a bookmark, a
            // typed URL), the browser silently ignores it — the fallback below covers that case too.
            onClick={() => { window.close(); setTimeout(() => router.push(`/email-templates/${templateId}`), 250); }}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Fermer cet onglet"
          >
            <ArrowLeft size={14} aria-hidden />Fermer
          </button>
          <span className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{template.name} <span className="font-normal text-slate-400 dark:text-slate-500">· Éditeur visuel</span></span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const win = window.open('', '_blank');
              if (win) {
                win.document.write('<!doctype html><title>Aperçu…</title><body style="display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;font-family:system-ui,sans-serif;color:#64748b">Chargement de l’aperçu…</body>');
              } else {
                toast.error('Autorisez les fenêtres pop-up pour prévisualiser ce modèle.');
              }
              previewWindowRef.current = win;
              preview.mutate();
            }}
            disabled={preview.isPending}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Eye size={14} aria-hidden />Prévisualiser
          </button>
          <VariablesMenu />
          <button type="button" onClick={() => save.mutate()} disabled={blocks.blocks.length === 0 || save.isPending} className="rounded-lg bg-slate-950 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-40">{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden p-3 md:p-4">
        <BlockEditor value={blocks} onChange={setBlocks} storageId={`email-template-${templateId}`} kind="EMAIL" fillHeight />
      </div>
    </div>
  );
}
