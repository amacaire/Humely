"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Eye, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { TemplatePreview } from '../../../../components/TemplatePreview';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

type EmailTemplate = {
  id: string;
  organizationId: string | null;
  name: string;
  subject: string;
  category: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
};

export default function EditEmailTemplate() {
  const params = useParams<{ templateId: string }>();
  const { data: template, isLoading } = useQuery<EmailTemplate>({ queryKey: ['email-template', params.templateId], queryFn: () => apiFetch(`/email-templates/${params.templateId}`) });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement…</div>;
  if (!template) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Modèle introuvable.</div>;

  return <TemplateForm key={template.id} templateId={params.templateId} template={template} />;
}

function TemplateForm({ templateId, template }: { templateId: string; template: EmailTemplate }) {
  const router = useRouter();
  const [name, setName] = useState(template.name);
  const [subject, setSubject] = useState(template.subject);
  const [category, setCategory] = useState(template.category);
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>(template.contentType);
  const [body, setBody] = useState(template.body);
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [error, setError] = useState('');

  const isSystem = template.organizationId === null;

  const previewMutation = useMutation({
    mutationFn: () => apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType, body, subject }) }),
    onSuccess: setPreview,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Prévisualisation impossible'),
  });

  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/email-templates/${templateId}`, { method: 'PATCH', body: JSON.stringify({ name, subject, category, contentType, body }) }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/email-templates/${templateId}`, { method: 'DELETE' }),
    onSuccess: () => router.push('/email-templates'),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/email-templates" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux modèles d’e-mails</Link>
      <h2 className="text-2xl font-semibold text-slate-900">{isSystem ? 'Modèle système (lecture seule)' : 'Modifier le modèle'}</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={isSystem} placeholder="Nom du modèle" className="h-11 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={isSystem} className="h-11 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <input value={subject} onChange={(e) => setSubject(e.target.value)} disabled={isSystem} placeholder="Sujet" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50" />

        {!isSystem && (
          <div className="flex gap-2">
            <button onClick={() => setContentType('HTML')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Éditeur HTML</button>
            <button onClick={() => setContentType('PLAINTEXT')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'PLAINTEXT' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Texte brut</button>
          </div>
        )}

        <textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={isSystem} rows={12} className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs disabled:bg-slate-50" />

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          Variables : <code>{'{{first_name}}'}</code> <code>{'{{last_name}}'}</code> <code>{'{{company_name}}'}</code> <code>{'{{campaign_name}}'}</code> <code>{'{{link}}'}</code>.
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 pt-4">
          <button onClick={() => previewMutation.mutate()} disabled={previewMutation.isPending} className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"><Eye size={15} />Prévisualiser</button>
          {!isSystem && (
            <div className="flex gap-2">
              <button onClick={() => confirm('Supprimer ce modèle ?') && deleteMutation.mutate()} className="flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600"><Trash2 size={15} />Supprimer</button>
              <button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          )}
        </div>
      </div>

      {preview && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <TemplatePreview html={preview.html} subject={preview.subject} />
        </div>
      )}
    </div>
  );
}
