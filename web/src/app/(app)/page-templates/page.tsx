"use client";

import Link from 'next/link';
import { Copy, Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { TemplatePreview } from '../../../components/TemplatePreview';

type PageTemplate = {
  id: string;
  organizationId: string | null;
  name: string;
  description: string;
  category: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
};

export default function PageTemplatesLibrary() {
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'library'>('mine');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [previewing, setPreviewing] = useState<PageTemplate | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [error, setError] = useState('');

  const { data: templates = [], isLoading } = useQuery<PageTemplate[]>({ queryKey: ['page-templates'], queryFn: () => apiFetch('/page-templates') });

  const previewMutation = useMutation({
    mutationFn: (template: PageTemplate) => apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: template.contentType, body: template.body }) }),
    onSuccess: (result) => setPreviewHtml(result.html),
  });

  function openPreview(template: PageTemplate) {
    setPreviewing(template);
    setPreviewHtml('');
    previewMutation.mutate(template);
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/page-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['page-templates'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/page-templates/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['page-templates'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });

  const categories = useMemo(() => ['Toutes', ...Array.from(new Set(templates.map((t) => t.category)))], [templates]);
  const filtered = useMemo(() => templates
    .filter((t) => (tab === 'mine' ? t.organizationId !== null : t.organizationId === null))
    .filter((t) => category === 'Toutes' || t.category === category)
    .filter((t) => t.name.toLowerCase().includes(search.toLowerCase())), [templates, tab, category, search]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Pages de simulation</h2>
          <p className="mt-1 text-sm text-slate-500">Répliques pédagogiques affichées après un clic dans une campagne.</p>
        </div>
        {canManage && <Link href="/page-templates/new" className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} />Créer un template</Link>}
      </header>

      <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-1 w-fit">
        <button onClick={() => setTab('mine')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'mine' ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>Mes templates</button>
        <button onClick={() => setTab('library')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'library' ? 'bg-slate-900 text-white' : 'text-slate-500'}`}>Bibliothèque Humely</button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un template…" className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm" />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm">
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}
      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
      {!isLoading && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
          Aucun template {tab === 'mine' ? 'personnalisé' : 'dans la bibliothèque'} pour le moment.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((template) => (
          <div key={template.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900">{template.name}</p>
                <span className="mt-1 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-600">{template.category}</span>
              </div>
            </div>
            <p className="mt-2 flex-1 text-xs text-slate-500 line-clamp-2">{template.description || 'Aucune description.'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => openPreview(template)} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"><Eye size={13} />Prévisualiser</button>
              {template.organizationId !== null && canManage && (
                <Link href={`/page-templates/${template.id}`} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"><Pencil size={13} />Modifier</Link>
              )}
              {canManage && (
                <button onClick={() => duplicateMutation.mutate(template.id)} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"><Copy size={13} />Dupliquer</button>
              )}
              {template.organizationId !== null && canManage && (
                <button onClick={() => confirm('Supprimer ce template ?') && deleteMutation.mutate(template.id)} className="flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600"><Trash2 size={13} /></button>
              )}
            </div>
          </div>
        ))}
      </div>

      {previewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPreviewing(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">{previewing.name}</h3>
              <button onClick={() => setPreviewing(null)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>
            {previewMutation.isPending ? <p className="text-sm text-slate-400">Chargement de l’aperçu…</p> : <TemplatePreview html={previewHtml} />}
          </div>
        </div>
      )}
    </div>
  );
}
