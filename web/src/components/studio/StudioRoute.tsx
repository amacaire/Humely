"use client";

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { Copy, FileCode2, Lock } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { apiFetch } from '../../lib/api';
import { useRequireAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { useCanEdit, useStudioTemplate } from './StudioEditor';

// The editor drives an iframe and the browser's own APIs: it has nothing to render on the server.
const StudioEditor = dynamic(() => import('./StudioEditor').then((m) => m.StudioEditor), { ssr: false, loading: () => <Shell><p className="text-sm text-slate-500">Ouverture de l’éditeur…</p></Shell> });

function Shell({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">{children}</div>;
}

function Notice({ icon, title, children, actions }: { icon: ReactNode; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <Shell>
      <div role="status" className="max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">{icon}</span>
        <h1 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">{title}</h1>
        <div className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{children}</div>
        <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
    </Shell>
  );
}

/** The route of the full-screen editor, for both kinds: loads the template, and explains plainly when it cannot be opened visually. */
export function StudioRoute({ kind }: { kind: 'page' | 'email' }) {
  const ready = useRequireAuth();
  const router = useRouter();
  const toast = useToast();
  const params = useParams<{ templateId: string }>();
  const id = params.templateId;
  const base = kind === 'page' ? '/page-templates' : '/email-templates';
  const { data: template, isLoading, error } = useStudioTemplate(kind, id, ready);
  const canEdit = useCanEdit(template);
  const noun = kind === 'page' ? 'page' : 'e-mail';

  useEffect(() => { if (template) document.title = `Studio — ${template.name}`; }, [template]);

  const duplicate = useMutation({
    mutationFn: () => apiFetch<{ id: string }>(`${base}/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (copy) => { toast.success('Copie créée : vous pouvez la modifier.'); router.push(`${base}/${copy.id}/editor`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });

  if (!ready) return null;
  if (isLoading) return <Shell><div role="status" className="w-72 space-y-3" aria-label="Chargement"><div className="h-4 animate-pulse rounded bg-slate-200 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-40 animate-pulse rounded-xl bg-slate-200 motion-reduce:animate-none dark:bg-slate-800" /></div></Shell>;
  if (error || !template) {
    return <Notice icon={<FileCode2 size={20} />} title={`${kind === 'page' ? 'Page' : 'E-mail'} introuvable`} actions={<Link href={base} className="inline-flex h-10 items-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white dark:bg-violet-600">Retour à la bibliothèque</Link>}>Ce {noun} n’existe pas, ou vous n’y avez pas accès.</Notice>;
  }
  if (template.organizationId === null || !canEdit) {
    const system = template.organizationId === null;
    return (
      <Notice icon={<Lock size={20} />} title="Lecture seule" actions={<>
        <button type="button" onClick={() => duplicate.mutate()} disabled={duplicate.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60"><Copy size={15} aria-hidden />{duplicate.isPending ? 'Copie…' : 'Dupliquer pour modifier'}</button>
        <Link href={base} className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300">Retour</Link>
      </>}>
        {system ? `« ${template.name} » est un modèle fourni par Humely : il ne se modifie pas directement.` : `Vous n’avez pas le droit de modifier « ${template.name} » (il appartient à un autre membre).`} Faites-en une copie à vous, puis personnalisez-la.
      </Notice>
    );
  }
  if (!template.blocks) {
    return (
      <Notice icon={<FileCode2 size={20} />} title="Ce modèle est écrit en code" actions={<>
        <Link href={`${base}/${id}`} className="inline-flex h-10 items-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white dark:bg-violet-600">Modifier le code</Link>
        <Link href={`${base}/new`} className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300">Créer un nouveau {noun} visuel</Link>
      </>}>
        « {template.name} » a été saisi en HTML : l’éditeur visuel ne peut pas le modifier sans le réécrire, et ne le fera jamais à votre place. Vous pouvez poursuivre dans l’éditeur de code, ou créer un nouveau {noun} visuel.
      </Notice>
    );
  }
  // Keyed so opening a different id fully remounts with fresh local state rather than syncing loaded data through an effect.
  return <StudioEditor key={template.id} kind={kind} template={template} />;
}
