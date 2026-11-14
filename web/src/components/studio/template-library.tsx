"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { Modal } from '../ui/Modal';
import { fieldClass } from './controls';

/** The person's own bookmarks of pages and e-mails (personal: nobody else sees them), shared with the asset library's key. */
export function useTemplateFavorites(kind: 'page' | 'email') {
  const queryClient = useQueryClient();
  const toast = useToast();
  const query = useQuery<{ page: string[]; email: string[]; asset: string[] }>({ queryKey: ['studio-favorites'], queryFn: () => apiFetch('/studio/favorites') });
  const ids = new Set(query.data?.[kind] ?? []);
  const toggle = useMutation({
    mutationFn: (id: string) => apiFetch(`/studio/favorites/${kind}/${id}`, { method: ids.has(id) ? 'DELETE' : 'PUT' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['studio-favorites'] }),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  return { ids, toggle: (id: string) => toggle.mutate(id) };
}

/** Quick rename from the library, without opening the editor or resending the document. */
export function RenameTemplateModal({ kind, template, onClose }: { kind: 'page' | 'email'; template: { id: string; name: string } | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? template?.name ?? '';
  const rename = useMutation({
    mutationFn: () => apiFetch(`/studio/templates/${kind}/${template!.id}/meta`, { method: 'PATCH', body: JSON.stringify({ name: value.trim() }) }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: [kind === 'page' ? 'page-templates' : 'email-templates'] }); toast.success('Renommé.'); setDraft(null); onClose(); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Renommage impossible'),
  });
  const close = () => { setDraft(null); onClose(); };
  const valid = value.trim().length > 0 && value.trim() !== template?.name;
  return (
    <Modal open={template !== null} onClose={close} title="Renommer" width="sm"
      footer={<><button type="button" onClick={close} className="min-h-10 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">Annuler</button><button type="button" onClick={() => rename.mutate()} disabled={!valid || rename.isPending} className="min-h-10 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white disabled:opacity-40 dark:bg-violet-600">{rename.isPending ? 'Enregistrement…' : 'Renommer'}</button></>}>
      <label htmlFor="rename-template" className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Nom</label>
      <input id="rename-template" data-autofocus value={value} onChange={(e) => setDraft(e.target.value)} maxLength={255} onKeyDown={(e) => { if (e.key === 'Enter' && valid && !rename.isPending) rename.mutate(); }} className={`${fieldClass} h-10`} />
    </Modal>
  );
}
