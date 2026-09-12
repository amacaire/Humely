"use client";

import Link from 'next/link';
import { ArrowLeft, Eye, Plus, Power, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { TemplatePreview } from '../../../../components/TemplatePreview';

const CATEGORIES = ['Microsoft 365', 'Finance', 'RH', 'IT', 'Général'];

type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
  category: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
  isActive: boolean;
};

export default function AdminEmailTemplates() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EmailTemplate | null>(null);
  const [previewing, setPreviewing] = useState<EmailTemplate | null>(null);
  const [preview, setPreview] = useState<{ html: string; subject?: string } | null>(null);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Général');
  const [contentType, setContentType] = useState<'PLAINTEXT' | 'HTML'>('HTML');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  const { data: templates = [], isLoading } = useQuery<EmailTemplate[]>({ queryKey: ['admin-email-templates'], queryFn: () => apiFetch('/admin/email-templates') });

  const previewMutation = useMutation({
    mutationFn: (template: EmailTemplate) => apiFetch<{ html: string; subject?: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ contentType: template.contentType, body: template.body, subject: template.subject }) }),
    onSuccess: setPreview,
  });

  function openPreview(template: EmailTemplate) {
    setPreviewing(template);
    setPreview(null);
    previewMutation.mutate(template);
  }

  function startEdit(template: EmailTemplate) {
    setEditing(template);
    setShowForm(true);
    setName(template.name);
    setSubject(template.subject);
    setCategory(template.category);
    setContentType(template.contentType);
    setBody(template.body);
  }

  function startCreate() {
    setEditing(null);
    setShowForm(true);
    setName(''); setSubject(''); setCategory('Général'); setContentType('HTML'); setBody('');
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { name, subject, category, contentType, body };
      return editing
        ? apiFetch(`/admin/email-templates/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : apiFetch('/admin/email-templates', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] });
      setShowForm(false);
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => apiFetch(`/admin/email-templates/${id}/active`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/email-templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-email-templates'] }),
  });

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour à l’administration</Link>
      <header className="flex items-end justify-between">
        <h2 className="text-2xl font-semibold text-slate-900">Modèles d’e-mails — bibliothèque système</h2>
        <button onClick={startCreate} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} />Créer un modèle</button>
      </header>

      {showForm && (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-6">
          <h3 className="text-sm font-bold text-slate-900">{editing ? 'Modifier le modèle' : 'Nouveau modèle système'}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom" className="h-11 rounded-lg border border-slate-200 px-3 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Sujet" className="h-11 w-full rounded-lg border border-slate-200 px-3 text-sm" />
          <div className="flex gap-2">
            <button onClick={() => setContentType('HTML')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'HTML' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>HTML</button>
            <button onClick={() => setContentType('PLAINTEXT')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contentType === 'PLAINTEXT' ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-600'}`}>Texte brut</button>
          </div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs" />
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Annuler</button>
            <button onClick={() => saveMutation.mutate()} disabled={!name || !subject || !body || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </div>
      )}

      {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {templates.map((template) => (
          <div key={template.id} className={`rounded-2xl border bg-white p-5 ${template.isActive ? 'border-slate-200' : 'border-slate-200 opacity-60'}`}>
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-slate-900">{template.name}</p>
                <span className="mt-1 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-600">{template.category}</span>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${template.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{template.isActive ? 'Actif' : 'Inactif'}</span>
            </div>
            <p className="mt-2 text-xs text-slate-500 line-clamp-2">{template.subject}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => openPreview(template)} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"><Eye size={13} />Aperçu</button>
              <button onClick={() => startEdit(template)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600">Modifier</button>
              <button onClick={() => toggleActiveMutation.mutate({ id: template.id, isActive: !template.isActive })} className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"><Power size={13} />{template.isActive ? 'Désactiver' : 'Activer'}</button>
              <button onClick={() => confirm('Supprimer définitivement ce modèle système ?') && deleteMutation.mutate(template.id)} className="flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600"><Trash2 size={13} /></button>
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
            {previewMutation.isPending || !preview ? <p className="text-sm text-slate-400">Chargement…</p> : <TemplatePreview html={preview.html} subject={preview.subject} />}
          </div>
        </div>
      )}
    </div>
  );
}
