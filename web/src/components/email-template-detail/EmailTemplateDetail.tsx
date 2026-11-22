"use client";

import { Loader2, RotateCcw, TriangleAlert, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { type TemplateBlockDocument } from '../../lib/template-blocks';
import { languageLabel } from '../../lib/template-languages';
import { useToast } from '../../lib/toast-context';
import { GenerateTemplateDialog } from '../assistant/GenerateTemplateDialog';
import { Problem, Switch, primaryClass, secondaryClass } from '../campaign-wizard/ui';
import { IdentityFields } from '../email-creator/IdentityFields';
import { useTemplateFavorites } from '../studio/template-library';
import { TemplatePreview } from '../TemplatePreview';
import { TranslateTemplateModal } from '../TranslateTemplateModal';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CodeField } from './CodeField';
import { DetailHeader, menuIcons } from './DetailHeader';
import { changedFields, contentSummary, fieldProblems, formatDayTime, statusWords, usageWords, type Fields } from './detail-model';

type EmailTemplate = {
  id: string; organizationId: string | null; name: string; subject: string; category: string; language: string; contentType: 'PLAINTEXT' | 'HTML'; body: string;
  editorMode: 'HTML' | 'VISUAL'; blocks: TemplateBlockDocument | null; isActive: boolean; translationOfId: string | null; createdBy: string | null; createdAt: string; updatedAt: string;
};
type ListedTemplate = { id: string; usageCount?: number };

/** A value that follows another a moment after it stops moving: the preview should not be asked for on every keystroke. */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setSettled(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return settled;
}

/** The page of one e-mail template: what it is, how it looks, and what can be changed about it. The content itself is edited in the Studio (one place); here only what describes it. */
export function EmailTemplateDetail({ id }: { id: string }) {
  const { data: template, isLoading, isError, refetch } = useQuery<EmailTemplate>({ queryKey: ['email-template', id], queryFn: () => apiFetch(`/email-templates/${id}`), retry: 1 });
  if (isLoading) return <div role="status" aria-label="Chargement du modèle" className="mx-auto max-w-6xl space-y-6"><div className="h-9 w-1/2 animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]"><div className="h-96 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-96 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div></div>;
  if (isError || !template) {
    return (
      <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-rose-50 px-6 py-8 text-center dark:border-rose-500/30 dark:bg-rose-950/30">
        <p className="text-base font-semibold text-rose-900 dark:text-rose-200">Ce modèle est introuvable</p>
        <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">Il a peut-être été supprimé, ou vous n’y avez pas accès.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2"><button type="button" onClick={() => void refetch()} className={secondaryClass}><RotateCcw size={15} aria-hidden />Réessayer</button><Link href="/email-templates" className={primaryClass}>Retour aux modèles</Link></div>
      </div>
    );
  }
  return <Template key={template.id} template={template} />;
}

function Template({ template }: { template: EmailTemplate }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const id = template.id;
  const system = template.organizationId === null;
  const canEdit = !system && (hasPermission('templates.edit_org') || (hasPermission('templates.edit_own') && template.createdBy === user?.id));
  const canCreate = hasPermission('templates.create');
  const canDelete = !system && hasPermission('templates.delete');
  const favorites = useTemplateFavorites('email');

  // What the person has edited, on top of what is stored: nothing is copied into state, so the page always shows what is saved until it is changed (a name changed in the Studio shows here too).
  const [edits, setEdits] = useState<Partial<Fields>>({});
  const [pendingBlocks, setPendingBlocks] = useState<TemplateBlockDocument | null>(null);
  const [pendingVersion, setPendingVersion] = useState(0);
  const [attempted, setAttempted] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);

  const stored: Fields = { name: template.name, subject: template.subject, category: template.category, language: template.language, isActive: template.isActive, contentType: template.contentType, body: template.body };
  const fields: Fields = { ...stored, ...edits };
  const visual = pendingBlocks !== null || template.editorMode === 'VISUAL';
  const code = !visual;
  const changed = changedFields(fields, stored).filter((key) => visual ? key !== 'body' && key !== 'contentType' : true);
  const dirty = changed.length > 0 || pendingBlocks !== null;
  const problems = fieldProblems(fields, { code });
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setEdits((current) => { const next = { ...current, [key]: value }; if (stored[key] === value) delete next[key]; return next; });
  const discard = () => { setEdits({}); setPendingBlocks(null); setAttempted(false); setSaveError(''); setConflict(false); };

  // Usage comes with the list (the same query the library uses): how many campaigns have ever used this template.
  const listing = useQuery<ListedTemplate[]>({ queryKey: ['email-templates'], queryFn: () => apiFetch('/email-templates'), staleTime: 30_000 });
  const usage = listing.data?.find((t) => t.id === id)?.usageCount ?? null;
  const source = useQuery<{ name: string }>({ queryKey: ['email-template-source', template.translationOfId], queryFn: () => apiFetch(`/email-templates/${template.translationOfId}`), enabled: Boolean(template.translationOfId), retry: false });

  // --- Preview: the real render of what is stored (or of what is being edited, once it is) ---
  const subject = useDebounced(fields.subject, 400);
  const body = useDebounced(fields.body, 600);
  const preview = useQuery<{ html: string; subject?: string }>({
    queryKey: ['email-detail-preview', id, template.updatedAt, system, visual ? `visual:${pendingVersion}` : `code:${fields.contentType}:${body}`, subject],
    queryFn: () => (system
      ? apiFetch(`/email-templates/${id}/preview`)
      : apiFetch('/templates/preview', { method: 'POST', body: JSON.stringify(visual ? { editorMode: 'VISUAL', blocks: pendingBlocks ?? template.blocks, subject, templateKind: 'EMAIL' } : { contentType: fields.contentType, body, subject, templateKind: 'EMAIL' }) })),
    placeholderData: (previous) => previous, staleTime: 30_000, retry: 1,
  });
  const summary = contentSummary(pendingBlocks ?? template.blocks, template.body);

  // --- Save ---
  const save = useMutation({
    mutationFn: () => apiFetch<EmailTemplate>(`/email-templates/${id}`, {
      method: 'PATCH',
      // The content a visual template is saved with is the latest one from the server (or the generated one): this page never writes a copy of the content it loaded a while ago over what the Studio saved since.
      body: JSON.stringify(visual
        ? { name: fields.name.trim(), subject: fields.subject.trim(), category: fields.category, language: fields.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: pendingBlocks ?? template.blocks, isActive: fields.isActive, baseUpdatedAt: template.updatedAt }
        : { name: fields.name.trim(), subject: fields.subject.trim(), category: fields.category, language: fields.language, contentType: fields.contentType, editorMode: 'HTML', body: fields.body, isActive: fields.isActive, baseUpdatedAt: template.updatedAt }),
    }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['email-template', id], saved);
      void queryClient.invalidateQueries({ queryKey: ['email-templates'] });
      setEdits({}); setPendingBlocks(null); setAttempted(false); setSaveError(''); setConflict(false);
      toast.success('Modifications enregistrées.');
    },
    onError: async (cause) => {
      if (cause instanceof HttpError && cause.code === 'TEMPLATE_CONFLICT') { await queryClient.refetchQueries({ queryKey: ['email-template', id] }); setConflict(true); return; }
      setSaveError(cause instanceof Error ? cause.message : 'Enregistrement impossible : réessayez.');
    },
  });
  const trySave = (then?: () => void) => {
    setAttempted(true); setSaveError('');
    if (Object.keys(problems).length > 0) return;
    save.mutate(undefined, { onSuccess: () => then?.() });
  };

  const duplicate = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`/email-templates/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (copy) => { void queryClient.invalidateQueries({ queryKey: ['email-templates'] }); toast.success('Copie créée : vous pouvez la modifier.'); router.push(`/email-templates/${copy.id}`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const translate = useMutation({
    mutationFn: (language: string) => apiFetch<{ id: string }>(`/email-templates/${id}/translate`, { method: 'POST', body: JSON.stringify({ language }) }),
    onSuccess: (copy) => { void queryClient.invalidateQueries({ queryKey: ['email-templates'] }); toast.success('Traduction créée — modifiez-la pour y ajouter le texte traduit.'); setTranslating(false); router.push(`/email-templates/${copy.id}`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Traduction impossible'),
  });
  const remove = useMutation({
    mutationFn: () => apiFetch(`/email-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['email-templates'] }); toast.success('Modèle supprimé.'); router.push('/email-templates'); },
    onError: (cause) => { setConfirmDelete(false); toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'); },
  });

  // Leaving with unsaved edits asks the browser to confirm.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const codeRef = useRef<HTMLDivElement>(null);
  const openStudio = () => { const go = () => router.push(`/email-templates/${id}/editor`); if (dirty && canEdit) trySave(go); else go(); };
  const primary = system || !canEdit
    ? { kind: 'duplicate' as const, onClick: () => duplicate.mutate(), pending: duplicate.isPending }
    : visual ? { kind: 'studio' as const, onClick: openStudio }
    : { kind: 'code' as const, onClick: () => { codeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); window.setTimeout(() => codeRef.current?.querySelector('textarea')?.focus(), 250); } };
  const blockedDelete = usage !== null && usage > 0;
  const menu = [
    ...(canCreate && !(system || !canEdit) ? [{ label: 'Dupliquer', icon: menuIcons.duplicate, onClick: () => duplicate.mutate(), disabled: duplicate.isPending }] : []),
    ...(canCreate ? [{ label: 'Traduire dans une autre langue…', icon: menuIcons.translate, onClick: () => setTranslating(true) }] : []),
    ...(canDelete ? ['separator' as const, { label: 'Supprimer', icon: menuIcons.remove, onClick: () => setConfirmDelete(true), danger: true, disabled: blockedDelete, hint: blockedDelete ? `Utilisé dans ${usage} campagne${usage! > 1 ? 's' : ''} : passez-le plutôt en brouillon.` : undefined }] : []),
  ];

  const previewDevice = useMemo(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 'mobile' : 'desktop') as 'mobile' | 'desktop', []);
  const status = statusWords(fields.isActive);
  const lead = changed.length > 0 && pendingBlocks ? 'Nouveau contenu et modifications non enregistrés' : pendingBlocks ? 'Nouveau contenu généré, non enregistré' : 'Modifications non enregistrées';

  return (
    // The save bar below sticks to the bottom of the screen: every control keeps clear of it when scrolled or focused into view.
    <div className="space-y-8 [&_button]:scroll-mb-28 [&_input]:scroll-mb-28 [&_label]:scroll-mb-28 [&_select]:scroll-mb-28 [&_textarea]:scroll-mb-28">
      <DetailHeader name={template.name} isActive={template.isActive} category={template.category} language={template.language} updatedAt={template.updatedAt} now={now} system={system || !canEdit} primary={primary} favorite={favorites.ids.has(id)} onFavorite={() => favorites.toggle(id)} menu={menu} />

      {conflict && (
        <div role="alert" className="flex flex-wrap items-start gap-x-4 gap-y-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-100">
          <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1"><p className="font-semibold">Ce modèle a été modifié ailleurs depuis que vous l’avez ouvert</p><p className="mt-1 leading-5">Le Studio ou un autre onglet l’a enregistré entre-temps. Rien n’a été écrasé. Vous pouvez reprendre la version enregistrée, ou enregistrer vos informations par-dessus : le contenu récemment modifié est alors conservé.</p></div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={discard} className={secondaryClass}>Reprendre la version enregistrée</button><button type="button" onClick={() => trySave()} className={primaryClass}>Enregistrer mes modifications</button></div>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0 space-y-8">
          <section aria-labelledby="preview-title">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <h3 id="preview-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Aperçu</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400" role="status">{pendingBlocks ? 'Contenu généré, pas encore enregistré' : dirty && code ? 'Avec vos modifications non enregistrées' : system ? 'Contenu du modèle Humely' : 'Contenu enregistré'}</p>
            </div>
            {preview.isLoading && <div role="status" className="h-96 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement de l’aperçu…</span></div>}
            {preview.isError && !preview.data && <Problem>L’aperçu n’a pas pu se charger. Le modèle est intact : réessayez dans un instant.</Problem>}
            {preview.data && <TemplatePreview html={preview.data.html} subject={preview.data.subject ?? fields.subject} defaultDevice={previewDevice} desktopWidth={760} />}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-slate-500 dark:text-slate-400">
              <p>
                {summary.blocks !== null ? `${summary.blocks} bloc${summary.blocks > 1 ? 's' : ''}` : 'Écrit en code'}
                {summary.variables.length > 0 && <> · variables : {summary.variables.map((v, i) => <span key={v}>{i > 0 && ', '}<code className="font-mono text-[13px] text-violet-700 dark:text-violet-300">{`{{${v}}}`}</code></span>)}</>}
              </p>
              {canEdit && (
                <div className="flex flex-wrap items-center gap-3">
                  {pendingBlocks && <button type="button" onClick={() => setPendingBlocks(null)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-medium text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400"><X size={14} aria-hidden />Abandonner le contenu généré</button>}
                  <GenerateTemplateDialog kind="EMAIL" onGenerated={(result) => { setPendingBlocks(result.blocks); setPendingVersion((v) => v + 1); }} />
                </div>
              )}
            </div>
            {canEdit && <p className="mt-1.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400">Générer avec l’IA remplace le contenu actuel : rien n’est enregistré avant « Enregistrer ».</p>}
          </section>

          {code && canEdit && <div ref={codeRef}><CodeField contentType={fields.contentType} body={fields.body} onContentType={(v) => set('contentType', v)} onBody={(v) => set('body', v)} error={attempted ? problems.body : undefined} /></div>}
        </div>

        <aside aria-label="Informations du modèle" className="min-w-0 space-y-8">
          <section aria-labelledby="info-title" className="space-y-5">
            <h3 id="info-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Informations</h3>
            {canEdit ? (
              <>
                <IdentityFields value={fields} onChange={(patch) => (['name', 'subject', 'category', 'language'] as const).forEach((key) => { const value = patch[key]; if (value !== undefined) set(key, value); })} showErrors={attempted} />
                <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                  <Switch checked={fields.isActive} onChange={(value) => set('isActive', value)} label="Disponible dans les campagnes" hint={status.meaning} />
                </div>
              </>
            ) : (
              <dl className="space-y-3 text-sm">
                {[['Nom', template.name], ['Objet', template.subject], ['Catégorie', template.category], ['Langue', languageLabel(template.language)]].map(([label, value]) => <div key={label}><dt className="text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{value}</dd></div>)}
              </dl>
            )}
          </section>

          {!system && (
            <section aria-labelledby="usage-title" className="space-y-3 border-t border-slate-100 pt-6 dark:border-slate-800">
              <h3 id="usage-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Utilisation</h3>
              <p className="text-sm leading-5 text-slate-700 dark:text-slate-300">{usage === null ? 'Calcul en cours…' : usageWords(usage)}</p>
              {blockedDelete && <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">Un modèle utilisé ne peut pas être supprimé : une campagne lancée garde l’e-mail tel qu’il a été envoyé. Pour ne plus le proposer, passez-le en brouillon.</p>}
              {template.translationOfId && source.data && <p className="text-sm text-slate-600 dark:text-slate-400">Traduction de <Link href={`/email-templates/${template.translationOfId}`} className="font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{source.data.name}</Link></p>}
              <dl className="space-y-1 pt-1 text-[13px] text-slate-500 dark:text-slate-400">
                <div className="flex justify-between gap-3"><dt>Créé le</dt><dd className="text-right">{formatDayTime(template.createdAt)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Dernière modification</dt><dd className="text-right">{formatDayTime(template.updatedAt)}</dd></div>
              </dl>
            </section>
          )}
        </aside>
      </div>

      {dirty && canEdit && (
        <div role="region" aria-label="Enregistrement des modifications" className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3 shadow-md motion-safe:animate-[pt-fade_180ms_ease-out_both] dark:border-slate-700 dark:bg-slate-900">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{lead}</p>
            {attempted && Object.keys(problems).length > 0 && <p role="alert" className="mt-0.5 text-sm text-rose-600 dark:text-rose-400">Complétez les champs signalés pour enregistrer.</p>}
            {saveError && <p role="alert" className="mt-0.5 text-sm text-rose-600 dark:text-rose-400">{saveError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={discard} disabled={save.isPending} className={secondaryClass}>Annuler</button>
            <button type="button" onClick={() => trySave()} disabled={save.isPending} className={primaryClass}>{save.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{save.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </div>
      )}

      <TranslateTemplateModal open={translating} onClose={() => setTranslating(false)} excludeLanguage={template.language} pending={translate.isPending} onPick={(language) => translate.mutate(language)} />
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => remove.mutate()} pending={remove.isPending} title="Supprimer ce modèle ?" description={`« ${template.name} »`} consequences={['Cette suppression est définitive.', 'Refusé s’il est utilisé par une campagne : passez-le plutôt en brouillon.']} confirmLabel="Supprimer définitivement" />
    </div>
  );
}
