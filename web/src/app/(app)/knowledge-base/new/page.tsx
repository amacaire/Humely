"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye } from 'lucide-react';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';

const CATEGORIES = ['Bases', 'Email', 'Mots de passe', 'Réseaux sociaux', 'Politique interne', 'Général'];

export default function NewKnowledgeBaseArticle() {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [category, setCategory] = useState('Général');
  const [summary, setSummary] = useState('');
  const [language, setLanguage] = useState('fr');
  const [body, setBody] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');

  const saveMutation = useMutation({
    mutationFn: () => apiFetch<{ id: string; title: string }>('/knowledge-base', { method: 'POST', body: JSON.stringify({ title, category, summary: summary || undefined, language, body, isActive }) }),
    onSuccess: (created) => {
      toast.success(`Article « ${created.title} » créé.`);
      router.push('/knowledge-base');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  const titleError = titleTouched && !title.trim() ? 'Le titre est obligatoire.' : null;
  const canSubmit = title.trim().length > 0 && body.trim().length > 0 && !saveMutation.isPending;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/knowledge-base" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à la base de connaissance</Link>
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Nouvel article</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => setTitleTouched(true)}
              placeholder="Titre de l'article *"
              className={`h-11 w-full rounded-lg border px-3 text-sm ${titleError ? 'border-rose-400' : 'border-slate-200 dark:border-slate-800'}`}
            />
            {titleError && <p className="mt-1 text-xs text-rose-600">{titleError}</p>}
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Résumé court (affiché dans la liste et les résultats de recherche)" className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
            <button onClick={() => setIsActive(false)} className={`rounded-md px-3 py-1 text-xs font-semibold ${!isActive ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Brouillon</button>
            <button onClick={() => setIsActive(true)} className={`rounded-md px-3 py-1 text-xs font-semibold ${isActive ? 'bg-emerald-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Publié</button>
          </div>
        </div>

        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="<p>Contenu de l'article…</p>" rows={14} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs" />

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button onClick={() => setPreview((v) => !v)} disabled={!body} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 disabled:opacity-40"><Eye size={15} />{preview ? 'Masquer l’aperçu' : 'Prévisualiser'}</button>
          <button onClick={() => { setTitleTouched(true); if (canSubmit) saveMutation.mutate(); }} disabled={!canSubmit} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Création…' : 'Créer l’article'}</button>
        </div>
      </div>

      {preview && body && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <TemplatePreview html={body} />
        </div>
      )}
    </div>
  );
}
