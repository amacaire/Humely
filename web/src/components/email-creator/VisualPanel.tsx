"use client";

import { Loader2, MailPlus } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { emptyDocument } from '../../lib/template-blocks';
import { primaryClass } from '../campaign-wizard/ui';
import { IdentityFields, type Identity } from './IdentityFields';

/** The blank page: name it, give it a subject, and land in the visual editor with nothing on the canvas — titles, texts, buttons and sections are added from there. */
export function VisualPanel({ identity, onIdentity, attempted, onAttempt }: { identity: Identity; onIdentity: (patch: Partial<Identity>) => void; attempted: boolean; onAttempt: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const create = useMutation({
    mutationFn: () => apiFetch<{ id: string }>('/email-templates', { method: 'POST', body: JSON.stringify({ name: identity.name.trim(), subject: identity.subject.trim(), category: identity.category, language: identity.language, contentType: 'HTML', editorMode: 'VISUAL', blocks: emptyDocument(), isActive: true }) }),
    onSuccess: (created) => router.push(`/email-templates/${created.id}/editor`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Création impossible'),
  });
  const ready = identity.name.trim().length > 0 && identity.subject.trim().length > 0;
  const submit = () => { onAttempt(); if (ready && !create.isPending) create.mutate(); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-6">
      <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">Vous arrivez sur une page blanche dans l’éditeur visuel : ajoutez-y titres, textes, boutons et sections, et voyez le résultat en direct.</p>
      <IdentityFields value={identity} onChange={onIdentity} showErrors={attempted} autoFocusName />
      <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
        <button type="submit" disabled={create.isPending} className={`${primaryClass} w-full sm:w-auto`}>
          {create.isPending ? <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <MailPlus size={16} aria-hidden />}{create.isPending ? 'Création…' : 'Créer et ouvrir l’éditeur'}
        </button>
      </div>
    </form>
  );
}
