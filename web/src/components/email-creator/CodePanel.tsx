"use client";

import { Eye, Loader2 } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useVariableInsertion } from '../../lib/insert-variable';
import { clearDraft } from '../../lib/template-draft';
import { useToast } from '../../lib/toast-context';
import { Field, Problem, primaryClass, secondaryClass, Switch } from '../campaign-wizard/ui';
import { TemplatePreview } from '../TemplatePreview';
import { TemplateVariablesPanel } from '../TemplateVariablesPanel';
import { IdentityFields, type Identity } from './IdentityFields';
import { EMAIL_VARIABLES, PAGE_VARIABLES } from './variables';

/**
 * Writing the message in code: the same four identifying fields, then the content (HTML or plain text) with the variables beside it, a real preview rendered by the server, and the status.
 * The request is the one this page always sent — name, subject, category, language, content type, HTML mode, body, active — nothing about it changed.
 */
export function CodePanel({ identity, onIdentity, attempted, onAttempt, kind = 'email' }: { identity: Identity; onIdentity: (patch: Partial<Identity>) => void; attempted: boolean; onAttempt: () => void; kind?: 'email' | 'page' }) {
  const page = kind === 'page';
  const router = useRouter();
  const toast = useToast();
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [error, setError] = useState('');
  const { ref: bodyRef, insert } = useVariableInsertion(body, setBody);

  const previewMutation = useMutation({
    mutationFn: () => apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify(page ? { contentType, body, templateKind: 'LANDING_PAGE' } : { contentType, body, subject: identity.subject, templateKind: 'EMAIL' }) }),
    onSuccess: setPreview,
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });
  const save = useMutation({
    mutationFn: () => apiFetch<{ id: string; name: string }>(page ? '/page-templates' : '/email-templates', { method: 'POST', body: JSON.stringify(page ? { name: identity.name.trim(), description: (identity.description ?? '').trim(), category: identity.category, language: identity.language, contentType, editorMode: 'HTML', body, isActive } : { name: identity.name.trim(), subject: identity.subject.trim(), category: identity.category, language: identity.language, contentType, editorMode: 'HTML', body, isActive }) }),
    onSuccess: (created) => { clearDraft('email-template-new'); toast.success(`Modèle « ${created.name} » créé.`); router.push(page ? '/page-templates' : '/email-templates'); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible : réessayez.'),
  });

  const hasBody = body.trim().length > 0;
  const ready = identity.name.trim().length > 0 && (page || identity.subject.trim().length > 0) && hasBody;
  const submit = () => { onAttempt(); setError(''); if (ready && !save.isPending) save.mutate(); };

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-8">
      <IdentityFields kind={kind} value={identity} onChange={onIdentity} showErrors={attempted} autoFocusName />

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Contenu du message</h3>
            {page
              ? <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">La page est servie dans un vrai navigateur. Les formulaires y sont neutralisés : rien de ce qui est saisi n’est collecté.</p>
              : <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">Placez <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[13px] dark:bg-slate-800">{'{{link}}'}</code> dans un <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[13px] dark:bg-slate-800">href</code> : il mène à la page de destination de la campagne.</p>}
          </div>
          <div role="group" aria-label="Format du contenu" className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {([['HTML', 'HTML'], ['PLAINTEXT', 'Texte brut']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={contentType === value} onClick={() => setContentType(value)} className={`min-h-9 rounded-lg px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${contentType === value ? 'bg-white font-semibold text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
          <div className="min-w-0 flex-1">
            <Field label={page ? 'Code de la page' : 'Code du message'} hint={contentType === 'HTML' ? (page ? 'Un bloc <style> est accepté et s’affiche tel quel.' : 'Un bloc <style> est accepté : ses règles sont converties en styles en ligne pour rester compatibles avec Gmail, Outlook et les autres messageries.') : 'Texte simple, sans mise en forme.'} error={attempted && !hasBody ? (page ? 'Le contenu est vide : écrivez votre page, ou utilisez un modèle de départ.' : 'Le contenu est vide : écrivez votre message, ou utilisez l’éditeur visuel.') : undefined}>
              {({ id, describedBy, invalid }) => (
                <textarea id={id} ref={bodyRef} aria-describedby={describedBy} aria-invalid={invalid} value={body} onChange={(e) => setBody(e.target.value)} rows={16} spellCheck={false} placeholder={page ? '<h1>Connexion</h1>\n<p>Bonjour {{first_name}}, identifiez-vous pour continuer.</p>\n<form>…</form>' : '<p>Bonjour {{first_name}},</p>\n<p>…</p>\n<a href="{{link}}">Consulter le document</a>'} className="min-h-[18rem] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 font-mono text-[13px] leading-6 text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 aria-[invalid=true]:border-rose-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" />
              )}
            </Field>
          </div>
          <div className="lg:pt-7"><TemplateVariablesPanel variables={page ? PAGE_VARIABLES : EMAIL_VARIABLES} onInsert={insert} /></div>
        </div>
      </div>

      <div className="space-y-4 border-t border-slate-100 pt-6 dark:border-slate-800">
        <Switch checked={isActive} onChange={setIsActive} label="Disponible dans les campagnes" hint={isActive ? 'Ce modèle pourra être choisi dès sa création.' : 'Enregistré en brouillon : il n’apparaîtra pas dans les campagnes tant que vous ne l’activez pas.'} />
        {error && <Problem>{error}</Problem>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => previewMutation.mutate()} disabled={!hasBody || previewMutation.isPending} className={secondaryClass}>
            {previewMutation.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Eye size={15} aria-hidden />}{previewMutation.isPending ? 'Chargement…' : 'Prévisualiser'}
          </button>
          <button type="submit" disabled={save.isPending} className={primaryClass}>{save.isPending ? 'Création…' : 'Créer le modèle'}</button>
        </div>
      </div>

      {preview && !previewMutation.isPending && (
        <section aria-label={page ? 'Aperçu de la page' : 'Aperçu du message'} className="motion-safe:animate-[pt-fade_180ms_ease-out_both]">
          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">Aperçu</h3>
          {page ? <TemplatePreview html={preview.html} devices={['desktop', 'tablet', 'mobile']} viewport /> : <TemplatePreview html={preview.html} subject={preview.subject ?? identity.subject} />}
        </section>
      )}
    </form>
  );
}
