"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Eye, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { TemplatePreview } from '../../../../components/TemplatePreview';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

type PageTemplate = {
  id: string;
  organizationId: string | null;
  name: string;
  description: string;
  category: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
};

export default function EditPageTemplate() {
  const params = useParams<{ templateId: string }>();
  const { data: template, isLoading } = useQuery<PageTemplate>({ queryKey: ['page-template', params.templateId], queryFn: () => apiFetch(`/page-templates/${params.templateId}`) });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement…</div>;
  if (!template) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Template introuvable.</div>;

  // Keyed so a navigation between two different templates fully remounts the form below
  // with fresh initial state, instead of syncing loaded data into state via an effect.
  return <TemplateForm key={template.id} templateId={params.templateId} template={template} />;
}

function TemplateForm({ templateId, template }: { templateId: string; template: PageTemplate }) {
  const router = useRouter();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description);
  const [category, setCategory] = useState(template.category);
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>(template.contentType);
  const [body, setBody] = useState(template.body);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [error, setError] = useState('');

  const isSystem = template.organizationId === null;

  const previewMutation = useMutation({
    mutationFn: () => apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType, body }) }),
    onSuccess: (result) => setPreviewHtml(result.html),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });

  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/page-templates/${templateId}`, { method: 'PATCH', body: JSON.stringify({ name, description, category, contentType, body }) }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/page-templates/${templateId}`, { method: 'DELETE' }),
    onSuccess: () => router.push('/page-templates'),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/page-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux pages de simulation</Link>
      <h2 className="text-2xl font-semibold text-slate-900">{isSystem ? 'Template système (lecture seule)' : 'Modifier le template'}</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={isSystem} placeholder="Nom du template" className="h-11 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={isSystem} className="h-11 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} disabled={isSystem} placeholder="Description" rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50" />

        {!isSystem && (
          <div className="flex gap-2">
            <button onClick={() => setContentType('HTML')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Éditeur HTML</button>
            <button onClick={() => setContentType('PLAINTEXT')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'PLAINTEXT' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Texte brut</button>
          </div>
        )}

        <textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={isSystem} rows={14} className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs disabled:bg-slate-50" />

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          Variables disponibles : <code>{'{{first_name}}'}</code> <code>{'{{last_name}}'}</code> <code>{'{{company_name}}'}</code> <code>{'{{campaign_name}}'}</code>.
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 pt-4">
          <button onClick={() => previewMutation.mutate()} disabled={previewMutation.isPending} className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"><Eye size={15} />Prévisualiser</button>
          {!isSystem && (
            <div className="flex gap-2">
              <button onClick={() => confirm('Supprimer ce template ?') && deleteMutation.mutate()} className="flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600"><Trash2 size={15} />Supprimer</button>
              <button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          )}
        </div>
      </div>

      {previewHtml !== null && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <TemplatePreview html={previewHtml} />
        </div>
      )}
    </div>
  );
}
