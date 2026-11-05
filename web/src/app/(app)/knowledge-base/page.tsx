"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { sortTemplates } from '../../../lib/template-sort';
import { TemplatePreview } from '../../../components/TemplatePreview';
import { TemplateGalleryCard, type GalleryTemplate } from '../../../components/TemplateGalleryCard';
import { TemplateGalleryFilters, type SortKey } from '../../../components/TemplateGalleryFilters';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';

type KnowledgeBaseArticle = GalleryTemplate & {
  title: string;
  summary: string | null;
  body: string;
};

export default function KnowledgeBasePage() {
  const router = useRouter();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canCreate = hasPermission('knowledge_base.create');
  const canEdit = hasPermission('knowledge_base.edit');
  const canDelete = hasPermission('knowledge_base.delete');
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'mine' | 'library'>('mine');
  const [status, setStatus] = useState<'Tous' | 'Actifs' | 'Brouillons'>('Tous');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [language, setLanguage] = useState('Toutes');
  const [sort, setSort] = useState<SortKey>('newest');
  const [previewing, setPreviewing] = useState<KnowledgeBaseArticle | null>(null);
  const [deleting, setDeleting] = useState<KnowledgeBaseArticle | null>(null);

  const { data: articlesRaw = [], isLoading } = useQuery<Array<{ id: string; organizationId: string | null; title: string; category: string; language: string; summary: string | null; body: string; isActive: boolean; createdAt: string }>>({
    queryKey: ['knowledge-base'],
    queryFn: () => apiFetch('/knowledge-base'),
  });
  const articles: KnowledgeBaseArticle[] = articlesRaw.map((a) => ({ ...a, name: a.title, contentType: 'HTML' as const }));

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/knowledge-base/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Article supprimé.');
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible'),
  });
  const duplicateMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ title: string }>(`/knowledge-base/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (created) => {
      toast.success(`Article dupliqué en « ${created.title} ».`);
      queryClient.invalidateQueries({ queryKey: ['knowledge-base'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });

  const tabArticles = useMemo(() => articles.filter((a) => (tab === 'mine' ? a.organizationId !== null : a.organizationId === null)), [articles, tab]);
  const categories = useMemo(() => Array.from(new Set(tabArticles.map((a) => a.category))).sort(), [tabArticles]);
  const languages = useMemo(() => Array.from(new Set(tabArticles.map((a) => a.language))).sort(), [tabArticles]);

  const filtered = useMemo(() => {
    const byStatus = tabArticles.filter((a) => {
      if (tab !== 'mine' || status === 'Tous') return true;
      return status === 'Actifs' ? a.isActive : !a.isActive;
    });
    const byFilters = byStatus
      .filter((a) => category === 'Toutes' || a.category === category)
      .filter((a) => language === 'Toutes' || a.language === language)
      .filter((a) => a.title.toLowerCase().includes(search.toLowerCase()) || (a.summary ?? '').toLowerCase().includes(search.toLowerCase()));
    return sortTemplates(byFilters, sort);
  }, [tabArticles, tab, status, category, language, search, sort]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Base de connaissance</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Bibliothèque de sensibilisation à la sécurité proposée à vos employés après une simulation.</p>
        </div>
        {canCreate && <Link href="/knowledge-base/new" className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} />Nouvel article</Link>}
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-fit">
          <button onClick={() => setTab('mine')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'mine' ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Mes articles</button>
          <button onClick={() => setTab('library')} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab === 'library' ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>Bibliothèque Humely</button>
        </div>
        {tab === 'mine' && (
          <div className="flex gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-fit">
            {(['Tous', 'Actifs', 'Brouillons'] as const).map((s) => (
              <button key={s} onClick={() => setStatus(s)} className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${status === s ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>{s}</button>
            ))}
          </div>
        )}
      </div>

      <TemplateGalleryFilters
        search={search} onSearchChange={setSearch}
        categories={categories} category={category} onCategoryChange={setCategory}
        languages={languages} language={language} onLanguageChange={setLanguage}
        sort={sort} onSortChange={setSort}
      />

      {isLoading && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}
      {!isLoading && filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-400 dark:text-slate-500">
          Aucun article ne correspond à ces filtres.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((article) => (
          <TemplateGalleryCard
            key={article.id}
            template={article}
            subtitle={article.summary ?? ''}
            statusBadge={article.organizationId !== null && !article.isActive ? { label: 'Brouillon', tone: 'draft' } : undefined}
            onPreview={() => setPreviewing(article)}
            onEdit={article.organizationId !== null && canEdit ? () => router.push(`/knowledge-base/${article.id}`) : undefined}
            onDuplicate={canCreate ? () => duplicateMutation.mutate(article.id) : undefined}
            onDelete={article.organizationId !== null && canDelete ? () => setDeleting(article) : undefined}
          />
        ))}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        pending={deleteMutation.isPending}
        title="Supprimer cet article ?"
        description={deleting ? `« ${deleting.title} »` : undefined}
        consequences={['Il ne sera plus consultable par vos employés.', 'Cette suppression est définitive.']}
        confirmLabel="Supprimer définitivement"
      />

      {previewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPreviewing(null)}>
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white dark:bg-slate-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">{previewing.title}</h3>
              <button onClick={() => setPreviewing(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">✕</button>
            </div>
            <TemplatePreview html={previewing.body} />
          </div>
        </div>
      )}
    </div>
  );
}
