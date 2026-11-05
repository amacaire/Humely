"use client";

import Link from 'next/link';
import { ArrowLeft, GitBranch, Plus, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { sortTemplates } from '../../../../lib/template-sort';
import { TEMPLATE_LANGUAGES } from '../../../../lib/template-languages';
import { TemplatePreview } from '../../../../components/TemplatePreview';
import { TemplateGalleryCard, type GalleryTemplate } from '../../../../components/TemplateGalleryCard';
import { TemplateGalleryFilters, type SortKey } from '../../../../components/TemplateGalleryFilters';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { HELP_CATEGORIES } from '../../../../lib/help-categories';

const EMPLOYEE_CATEGORIES = ['Bases', 'Email', 'Mots de passe', 'Réseaux sociaux', 'Prise en main', 'Général'];
/** The help centre's categories are a closed list shared with the API (which rejects any other one) — see lib/help-categories.ts. */
const categoriesFor = (audience: 'EMPLOYEE' | 'ADMIN'): readonly string[] => (audience === 'ADMIN' ? HELP_CATEGORIES : EMPLOYEE_CATEGORIES);

type Article = GalleryTemplate & { title: string; summary: string | null; audience: 'EMPLOYEE' | 'ADMIN'; slug: string | null; feedback: { helpful: number; notHelpful: number } | null };

const TABS: { key: 'EMPLOYEE' | 'ADMIN'; label: string }[] = [
  { key: 'EMPLOYEE', label: 'Bibliothèque employés' },
  { key: 'ADMIN', label: 'Centre d’aide (admins)' },
];

export default function AdminKnowledgeBase() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [audience, setAudience] = useState<'EMPLOYEE' | 'ADMIN'>('EMPLOYEE');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Article | null>(null);
  const [previewing, setPreviewing] = useState<Article | null>(null);
  const [deleting, setDeleting] = useState<Article | null>(null);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState('Général');
  const [articleLanguage, setArticleLanguage] = useState('fr');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('Toutes');
  const [filterLanguage, setFilterLanguage] = useState('Toutes');
  const [sort, setSort] = useState<SortKey>('newest');

  const { data: articlesRaw = [], isLoading } = useQuery<Array<{ id: string; audience: 'EMPLOYEE' | 'ADMIN'; slug: string | null; title: string; category: string; language: string; summary: string | null; body: string; isActive: boolean; createdAt: string; feedback: { helpful: number; notHelpful: number } | null }>>({
    queryKey: ['admin-knowledge-base'],
    queryFn: () => apiFetch('/admin/knowledge-base'),
  });
  const articles: Article[] = articlesRaw.map((a) => ({ ...a, name: a.title, contentType: 'HTML' as const, organizationId: null }));
  const tabArticles = useMemo(() => articles.filter((a) => a.audience === audience), [articles, audience]);

  function startEdit(article: Article) {
    setEditing(article);
    setError('');
    setShowForm(true);
    setTitle(article.title);
    setSummary(article.summary ?? '');
    setCategory(article.category);
    setArticleLanguage(article.language);
    setBody(article.body);
  }

  function startCreate() {
    setEditing(null);
    setShowForm(true);
    setError('');
    setTitle(''); setSummary(''); setCategory(audience === 'ADMIN' ? 'Prise en main' : 'Général'); setArticleLanguage('fr'); setBody('');
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = { audience, title, summary: summary || undefined, category, language: articleLanguage, body };
      return editing
        ? apiFetch(`/admin/knowledge-base/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : apiFetch('/admin/knowledge-base', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-knowledge-base'] });
      setShowForm(false);
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Enregistrement impossible'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/knowledge-base/${id}`, { method: 'DELETE' }),
    onSuccess: () => { setDeleting(null); queryClient.invalidateQueries({ queryKey: ['admin-knowledge-base'] }); },
  });

  const categories = useMemo(() => Array.from(new Set(tabArticles.map((a) => a.category))).sort(), [tabArticles]);
  const languages = useMemo(() => Array.from(new Set(tabArticles.map((a) => a.language))).sort(), [tabArticles]);
  const filtered = useMemo(() => {
    const byFilters = tabArticles
      .filter((a) => filterCategory === 'Toutes' || a.category === filterCategory)
      .filter((a) => filterLanguage === 'Toutes' || a.language === filterLanguage)
      .filter((a) => a.title.toLowerCase().includes(search.toLowerCase()));
    return sortTemplates(byFilters, sort);
  }, [tabArticles, filterCategory, filterLanguage, search, sort]);

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à l’administration</Link>
      <header className="flex items-end justify-between">
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Base de connaissance — contenu global</h2>
        <button onClick={startCreate} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15} />Nouvel article</button>
      </header>

      <div className="flex gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 w-fit">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => { setAudience(t.key); setShowForm(false); setFilterCategory('Toutes'); }} className={`rounded-lg px-4 py-2 text-xs font-semibold ${audience === t.key ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400'}`}>{t.label}</button>
        ))}
      </div>

      {audience === 'ADMIN' && (
        <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <GitBranch size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600" />
          <span>Les articles du centre d’aide marqués « Géré dans le dépôt » sont versionnés avec le produit (<code className="font-mono">api/src/knowledge-base/help-center/content.ts</code>) et republiés à chaque déploiement : modifiez-les là, pas ici. Un article créé ici reste possible pour un besoin ponctuel.</span>
        </p>
      )}

      {showForm && (
        <div className="space-y-4 rounded-2xl border border-amber-200 bg-amber-50/40 p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {editing ? 'Modifier l’article' : `Nouvel article — ${audience === 'EMPLOYEE' ? 'bibliothèque employés' : 'centre d’aide admins'}`}
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre" className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm sm:col-span-2" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {categoriesFor(audience).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">Langue</label>
            <select value={articleLanguage} onChange={(e) => setArticleLanguage(e.target.value)} className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
              {TEMPLATE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
            </select>
          </div>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Résumé court" className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
          <div className="grid gap-3 lg:grid-cols-2">
            <div>
              <label htmlFor="kb-body" className="text-xs font-semibold text-slate-600 dark:text-slate-400">Contenu (HTML)</label>
              <textarea id="kb-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder="<p>Contenu de l'article…</p>" rows={16} aria-describedby="kb-body-help" className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 font-mono text-xs" />
              <p id="kb-body-help" className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">Balises utiles : &lt;h2&gt; (un sommaire apparaît dès 3 sections), &lt;p&gt;, &lt;ul&gt;/&lt;ol&gt;, &lt;strong&gt;, &lt;a href=&quot;/help/…&quot;&gt;, &lt;blockquote&gt;. Le HTML est nettoyé à l’enregistrement (scripts et attributs dangereux retirés).</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Aperçu</p>
              <div className="mt-1 max-h-[420px] overflow-auto rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                {body.trim() ? <TemplatePreview html={body} /> : <p className="text-xs text-slate-400">L’aperçu s’affiche ici pendant la saisie.</p>}
              </div>
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-400">Annuler</button>
            <button onClick={() => saveMutation.mutate()} disabled={!title || !body || saveMutation.isPending} className="rounded-lg bg-slate-950 px-5 py-2 text-sm font-semibold text-white disabled:opacity-40">{saveMutation.isPending ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </div>
      )}

      <TemplateGalleryFilters
        search={search} onSearchChange={setSearch}
        categories={categories} category={filterCategory} onCategoryChange={setFilterCategory}
        languages={languages} language={filterLanguage} onLanguageChange={setFilterLanguage}
        sort={sort} onSortChange={setSort}
      />

      {isLoading && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((article) => {
          // Repository articles are republished from content.ts on every boot: the API refuses to edit or delete them (409).
          const managed = Boolean(article.slug);
          return (
            <TemplateGalleryCard
              key={article.id}
              template={article}
              subtitle={article.summary ?? ''}
              statusBadge={{ label: managed ? 'Géré dans le dépôt' : article.isActive ? 'Actif' : 'Inactif', tone: article.isActive ? 'active' : 'inactive' }}
              onPreview={() => setPreviewing(article)}
              onEdit={managed ? undefined : () => startEdit(article)}
              onDelete={managed ? undefined : () => setDeleting(article)}
              extra={article.feedback ? (
                <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400" title="Réponses à « Cet article vous a-t-il aidé ? »">
                  <span className="flex items-center gap-1"><ThumbsUp size={12} aria-hidden /><span className="sr-only">Utile :</span>{article.feedback.helpful}</span>
                  <span className="flex items-center gap-1"><ThumbsDown size={12} aria-hidden /><span className="sr-only">Pas utile :</span>{article.feedback.notHelpful}</span>
                </span>
              ) : undefined}
            />
          );
        })}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        pending={deleteMutation.isPending}
        title="Supprimer cet article ?"
        description={deleting ? `« ${deleting.title} »` : undefined}
        consequences={['L’article disparaît immédiatement pour toutes les organisations.', 'Les liens qui pointent vers lui mènent à « Article introuvable ».', 'Cette suppression est définitive.']}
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
