"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Eye, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

const CATEGORIES = ['Bases', 'Email', 'Mots de passe', 'Réseaux sociaux', 'Politique interne', 'Général'];

type KnowledgeBaseArticle = {
  id: string;
  organizationId: string | null;
  title: string;
  category: string;
  summary: string | null;
  language: string;
  body: string;
  isActive: boolean;
};

export default function EditKnowledgeBaseArticle() {
  const params = useParams<{ articleId: string }>();
  const { data: article, isLoading } = useQuery<KnowledgeBaseArticle>({ queryKey: ['knowledge-base', params.articleId], queryFn: () => apiFetch(`/knowledge-base/${params.articleId}`) });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500 dark:text-slate-400">Chargement…</div>;
  if (!article) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Article introuvable.</div>;

  return <ArticleForm key={article.id} articleId={params.articleId} article={article} />;
}

function ArticleForm({ articleId, article }: { articleId: string; article: KnowledgeBaseArticle }) {
  const router = useRouter();
  const toast = useToast();
  const [title, setTitle] = useState(article.title);
  const [category, setCategory] = useState(article.category);
  const [summary, setSummary] = useState(article.summary ?? '');
  const [language, setLanguage] = useState(article.language);
  const [body, setBody] = useState(article.body);
  const [isActive, setIsActive] = useState(article.isActive);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');

  const isSystem = article.organizationId === null;

  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/knowledge-base/${articleId}`, { method: 'PATCH', body: JSON.stringify({ title, category, summary: summary || undefined, language, body, isActive }) }),
    onSuccess: () => toast.success('Article mis à jour.'),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Mise à jour impossible'),
  });

  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/knowledge-base/${articleId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Article supprimé.');
      router.push('/knowledge-base');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/knowledge-base" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à la base de connaissance</Link>
      <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{isSystem ? 'Article système (lecture seule)' : 'Modifier l’article'}</h2>

      <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} disabled={isSystem} placeholder="Titre de l'article" className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} disabled={isSystem} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <input value={summary} onChange={(e) => setSummary(e.target.value)} disabled={isSystem} placeholder="Résumé court" className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} disabled={isSystem} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm disabled:bg-slate-50 dark:disabled:bg-slate-800">
              {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
            </select>
          </div>
          {!isSystem && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
              <button onClick={() => setIsActive(false)} className={`rounded-md px-3 py-1 text-xs font-semibold ${!isActive ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Brouillon</button>
              <button onClick={() => setIsActive(true)} className={`rounded-md px-3 py-1 text-xs font-semibold ${isActive ? 'bg-emerald-600 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Publié</button>
            </div>
          )}
        </div>

        <textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={isSystem} rows={14} className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs disabled:bg-slate-50 dark:disabled:bg-slate-800" />

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
          <button onClick={() => setPreview((v) => !v)} className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300"><Eye size={15} />{preview ? 'Masquer l’aperçu' : 'Prévisualiser'}</button>
          {!isSystem && (
            <div className="flex gap-2">
              <button onClick={() => setConfirmDelete(true)} disabled={deleteMutation.isPending} className="flex items-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-600 disabled:opacity-40"><Trash2 size={15} />Supprimer</button>
              <button onClick={() => saveMutation.mutate()} disabled={!title.trim() || !body.trim() || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          )}
        </div>
      </div>

      {preview && body && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <TemplatePreview html={body} />
        </div>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => deleteMutation.mutate()}
        pending={deleteMutation.isPending}
        title="Supprimer cet article ?"
        description={`« ${article.title} »`}
        consequences={['Il ne sera plus consultable par vos employés.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
