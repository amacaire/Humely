"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { Modal } from '../ui/Modal';
import { fieldClass } from './controls';

type Favorites = { page: string[]; email: string[]; asset: string[]; scenario: string[] };
const FAVORITES_KEY = ['studio-favorites'];

/**
 * The person's own bookmarks of pages, e-mails and library scenarios (personal: nobody else sees them), shared with the asset library's key. A toggle shows at once (the star does not wait for the
 * server) and is put back, with a message, if the server refuses; the saved list is read again afterwards either way, so what is displayed is always what is stored.
 */
export function useTemplateFavorites(kind: 'page' | 'email' | 'scenario') {
  const queryClient = useQueryClient();
  const toast = useToast();
  const query = useQuery<Favorites>({ queryKey: FAVORITES_KEY, queryFn: () => apiFetch('/studio/favorites') });
  const ids = new Set(query.data?.[kind] ?? []);
  const toggle = useMutation({
    mutationFn: ({ id, on }: { id: string; on: boolean }) => apiFetch(`/studio/favorites/${kind}/${id}`, { method: on ? 'PUT' : 'DELETE' }),
    onMutate: async ({ id, on }) => {
      await queryClient.cancelQueries({ queryKey: FAVORITES_KEY });
      const before = queryClient.getQueryData<Favorites>(FAVORITES_KEY);
      if (before) queryClient.setQueryData<Favorites>(FAVORITES_KEY, { ...before, [kind]: on ? [...new Set([...(before[kind] ?? []), id])] : (before[kind] ?? []).filter((x) => x !== id) });
      return { before };
    },
    onError: (cause, _vars, context) => {
      if (context?.before) queryClient.setQueryData(FAVORITES_KEY, context.before);
      toast.error(cause instanceof Error ? cause.message : 'Action impossible');
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: FAVORITES_KEY }),
  });
  return {
    ids,
    /** Loaded: until then a star would show "not a favourite" for something that may be one. */
    ready: query.isSuccess,
    failed: query.isError,
    toggle: (id: string) => {
      const current = queryClient.getQueryData<Favorites>(FAVORITES_KEY)?.[kind] ?? [];
      toggle.mutate({ id, on: !current.includes(id) });
    },
  };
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
