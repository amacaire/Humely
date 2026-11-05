"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, Clock, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { publicApiFetch } from '../../../lib/api';
import { categoryIcon, estimateReadingMinutes } from '../../../lib/kb-category';

type Article = { id: string; title: string; category: string; summary: string | null; body: string; createdAt: string };

const RECENT_COUNT = 6;

export default function PublicKnowledgeBasePage() {
  const params = useParams<{ orgSlug: string }>();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const { data: articles = [], isLoading, isError } = useQuery<Article[]>({
    queryKey: ['public-knowledge-base', params.orgSlug],
    queryFn: () => publicApiFetch(`/public/knowledge-base?org=${encodeURIComponent(params.orgSlug)}`),
    retry: false,
  });

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles) counts.set(a.category, (counts.get(a.category) ?? 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [articles]);

  const isFiltering = Boolean(search.trim()) || category !== null;

  const filtered = useMemo(() => articles
    .filter((a) => category === null || a.category === category)
    .filter((a) => a.title.toLowerCase().includes(search.toLowerCase()) || (a.summary ?? '').toLowerCase().includes(search.toLowerCase())),
  [articles, category, search]);

  const recent = useMemo(() => [...articles].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, RECENT_COUNT), [articles]);

  const displayed = isFiltering ? filtered : recent;

  function pickCategory(c: string) {
    setCategory(c);
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="bg-gradient-to-br from-violet-600 to-indigo-700 px-4 pb-20 pt-14">
        <div className="mx-auto max-w-4xl text-center">
          <div className="flex items-center justify-center gap-2 text-violet-100"><ShieldCheck size={18} /><span className="text-xs font-semibold uppercase tracking-wide">Base de connaissance</span></div>
          <h1 className="mt-3 text-3xl font-bold text-white sm:text-4xl">Comment pouvons-nous vous aider ?</h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-violet-100">Des conseils pratiques pour reconnaître le phishing et adopter les bons réflexes au quotidien.</p>

          <div className="relative mx-auto mt-8 max-w-xl">
            <Search size={18} className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCategory(null); }}
              placeholder="Rechercher un article…"
              className="h-14 w-full rounded-2xl border-0 pl-14 pr-5 text-sm text-slate-900 shadow-xl shadow-indigo-900/20 outline-none ring-2 ring-transparent placeholder:text-slate-400 focus:ring-white"
            />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 pb-16">
        {isError && <div className="-mt-10 rounded-2xl border border-rose-200 bg-white p-8 text-center text-sm text-rose-700 shadow-lg">Bibliothèque introuvable.</div>}

        {!isError && (
          <>
            {!isLoading && categoryCounts.length > 0 && (
              <div className="-mt-10 grid gap-3 sm:grid-cols-2">
                {categoryCounts.map(([c, count]) => {
                  const Icon = categoryIcon(c);
                  const active = category === c;
                  return (
                    <button
                      key={c}
                      onClick={() => (active ? setCategory(null) : pickCategory(c))}
                      className={`flex items-start gap-3 rounded-2xl border bg-white p-5 text-left shadow-lg shadow-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-xl ${active ? 'border-violet-400 ring-2 ring-violet-200' : 'border-slate-200'}`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Icon size={19} /></span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-slate-900">{c}</span>
                        <span className="mt-0.5 block text-xs text-slate-400">{count} article{count > 1 ? 's' : ''}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div ref={resultsRef} className="mt-10 scroll-mt-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  {!isFiltering && <Sparkles size={15} className="text-violet-500" />}
                  {isFiltering ? (category ? category : `Résultats pour « ${search} »`) : 'Derniers articles'}
                </h2>
                {isFiltering && (
                  <button onClick={() => { setSearch(''); setCategory(null); }} className="text-xs font-semibold text-violet-600 hover:text-violet-700">← Toutes les catégories</button>
                )}
              </div>

              {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
              {!isLoading && displayed.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-400">Aucun article ne correspond à votre recherche.</div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                {displayed.map((article) => {
                  const Icon = categoryIcon(article.category);
                  return (
                    <Link key={article.id} href={`/learn/${params.orgSlug}/${article.id}`} className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-violet-200 hover:shadow-md">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-400 group-hover:bg-violet-50 group-hover:text-violet-600"><Icon size={16} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">{article.title}</span>
                        {article.summary && <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{article.summary}</span>}
                        <span className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold uppercase tracking-wide">{article.category}</span>
                          <span className="flex items-center gap-1"><Clock size={11} />{estimateReadingMinutes(article.body)} min</span>
                        </span>
                      </span>
                      <ArrowRight size={14} className="mt-1 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-violet-500" />
                    </Link>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
