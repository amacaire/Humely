"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { HumelyMark } from '../../../../components/brand/HumelyLogo';
import { useQuery } from '@tanstack/react-query';
import { publicApiFetch } from '../../../../lib/api';

type Article = { id: string; title: string; category: string; body: string };

export default function PublicKnowledgeBaseArticlePage() {
  const params = useParams<{ orgSlug: string; articleId: string }>();
  const { data: article, isLoading, isError } = useQuery<Article>({
    queryKey: ['public-knowledge-base', params.orgSlug, params.articleId],
    queryFn: () => publicApiFetch(`/public/knowledge-base/${params.articleId}?org=${encodeURIComponent(params.orgSlug)}`),
    retry: false,
  });

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2 text-slate-500"><HumelyMark height={24} decorative /><span className="text-xs font-semibold uppercase tracking-wide">Humely · Sensibilisation à la sécurité</span></div>
        <Link href={`/learn/${params.orgSlug}`} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour à la bibliothèque</Link>

        {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
        {isError && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">Article introuvable.</div>}

        {article && (
          <article className="rounded-2xl border border-slate-200 bg-white p-8">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{article.category}</span>
            <h1 className="mt-3 text-2xl font-bold text-slate-900">{article.title}</h1>
            <div
              className="mt-6 space-y-3 text-sm leading-6 text-slate-700 [&_a]:text-violet-600 [&_a]:underline [&_h2]:mt-5 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:font-bold [&_h3]:text-slate-900 [&_li]:ml-5 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc"
              dangerouslySetInnerHTML={{ __html: article.body }}
            />
          </article>
        )}
      </div>
    </main>
  );
}
