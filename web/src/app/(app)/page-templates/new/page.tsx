"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { TemplatePreview } from '../../../../components/TemplatePreview';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

export default function NewPageTemplate() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Général');
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [error, setError] = useState('');

  const previewMutation = useMutation({
    mutationFn: () => apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType, body }) }),
    onSuccess: (result) => setPreviewHtml(result.html),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });

  const saveMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string }>('/page-templates', { method: 'POST', body: JSON.stringify({ name, description, category, contentType, body }) }),
    onSuccess: (created) => router.push(`/page-templates/${created.id}`),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/page-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux pages de simulation</Link>
      <h2 className="text-2xl font-semibold text-slate-900">Nouveau template de page</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du template" className="h-11 rounded-lg border border-slate-200 px-3 text-sm" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (visible dans la bibliothèque)" rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />

        <div className="flex gap-2">
          <button onClick={() => setContentType('HTML')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Éditeur HTML</button>
          <button onClick={() => setContentType('PLAINTEXT')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'PLAINTEXT' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Texte brut</button>
        </div>

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={contentType === 'HTML' ? '<div>Contenu de la page…</div>' : 'Contenu texte de la page…'}
          rows={14}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
        />

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          Variables disponibles : <code>{'{{first_name}}'}</code> <code>{'{{last_name}}'}</code> <code>{'{{company_name}}'}</code> <code>{'{{campaign_name}}'}</code>. Les formulaires sont automatiquement neutralisés : aucune donnée saisie n’est jamais collectée.
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 pt-4">
          <button onClick={() => previewMutation.mutate()} disabled={!body || previewMutation.isPending} className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"><Eye size={15} />Prévisualiser</button>
          <button onClick={() => saveMutation.mutate()} disabled={!name || !body || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Création…' : 'Créer le template'}</button>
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
