"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronRight, LifeBuoy, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { estimateReadingMinutes } from '../../../../lib/kb-category';
import { withHeadingAnchors } from '../../../../lib/help-search';
import { SupportDialog } from '../../../../components/help/SupportDialog';
import { useDocumentTitle } from '../../../../lib/use-document-title';
import { articleHref, categoryAnchor, type HelpArticle } from '../../../../lib/help-article';

type HelpArticleDetail = HelpArticle & { myFeedback: boolean | null };

const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const quietLink = 'rounded-sm font-medium text-slate-500 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100';

/** Centre d’aide / <thème> — the theme links to its section of the help home. */
function Breadcrumb({ category }: { category?: string }) {
  return (
    <nav aria-label="Fil d’Ariane" className="text-xs">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li><Link href="/help" className={quietLink}>Centre d’aide</Link></li>
        {category && (
          <>
            <li aria-hidden><ChevronRight size={12} className="text-slate-300 dark:text-slate-600" /></li>
            <li><Link href={`/help#${categoryAnchor(category)}`} className={quietLink}>{category}</Link></li>
          </>
        )}
      </ol>
    </nav>
  );
}

/**
 * The end of an article: "Cet article vous a-t-il aidé ?" (one answer per person, which they can change — admins see the totals
 * in the KB admin) and, next to it, the question to the team. One place for both, not three stacked boxes.
 */
function ArticleFooter({ article, onContact }: { article: HelpArticleDetail; onContact: () => void }) {
  const queryClient = useQueryClient();
  const key = article.slug ?? article.id;
  const [vote, setVote] = useState<boolean | null>(article.myFeedback);
  useEffect(() => setVote(article.myFeedback), [article.myFeedback]);
  const send = useMutation({
    mutationFn: (helpful: boolean) => apiFetch(`/help-center/${key}/feedback`, { method: 'POST', body: JSON.stringify({ helpful }) }),
    onMutate: (helpful) => { const previous = vote; setVote(helpful); return { previous }; },
    onError: (_error, _helpful, context) => setVote(context?.previous ?? null),
    onSuccess: (_data, helpful) => queryClient.setQueryData<HelpArticleDetail>(['help-center', key], (current) => (current ? { ...current, myFeedback: helpful } : current)),
  });
  const button = (helpful: boolean, label: string, Icon: typeof ThumbsUp) => (
    <button
      type="button"
      aria-pressed={vote === helpful}
      disabled={send.isPending}
      onClick={() => send.mutate(helpful)}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 ${vote === helpful ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}
    >
      <Icon size={14} aria-hidden />{label}
    </button>
  );
  return (
    <footer className="mt-10 border-t border-slate-100 pt-6 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="feedback-title" className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cet article vous a-t-il aidé ?</h2>
          <div role="group" aria-labelledby="feedback-title" className="flex gap-2">{button(true, 'Oui', ThumbsUp)}{button(false, 'Non', ThumbsDown)}</div>
        </div>
        <button type="button" onClick={onContact} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg text-sm font-medium text-violet-700 outline-none hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">
          <LifeBuoy size={15} aria-hidden />Poser une question à l’équipe
        </button>
      </div>
      <p aria-live="polite" className="mt-3 text-xs text-slate-500 empty:hidden dark:text-slate-400">
        {send.isError ? 'Votre réponse n’a pas pu être enregistrée. Réessayez.' : vote === true ? 'Merci pour votre retour.' : vote === false ? 'Merci. Dites-nous ce qui manquait : l’équipe Humely complète les guides à partir de vos questions.' : null}
      </p>
    </footer>
  );
}

export default function HelpArticlePage() {
  const params = useParams<{ articleId: string }>();
  const key = params.articleId;
  const [supportOpen, setSupportOpen] = useState(false);
  const { data: article, isLoading, isError } = useQuery<HelpArticleDetail>({ queryKey: ['help-center', key], queryFn: () => apiFetch(`/help-center/${encodeURIComponent(key)}`), retry: false });
  // Already fetched and cached by the help home in the common case (arriving via a click); a direct link
  // just pays for one extra request rather than needing its own endpoint.
  const { data: all = [] } = useQuery<HelpArticle[]>({ queryKey: ['help-center'], queryFn: () => apiFetch('/help-center') });

  const related = useMemo(
    () => (article ? all.filter((a) => a.id !== article.id && a.category === article.category).slice(0, 4) : []),
    [all, article],
  );
  const body = useMemo(() => (article ? withHeadingAnchors(article.body) : { html: '', headings: [] }), [article]);

  useDocumentTitle(article ? `${article.title} · Centre d’aide Humely` : isError ? 'Article introuvable · Centre d’aide Humely' : null);

  const support = supportOpen && <SupportDialog open onClose={() => setSupportOpen(false)} article={article ? article.slug ?? article.id : key} articleTitle={article?.title} />;

  if (isLoading) {
    return (
      <div role="status" className="max-w-5xl space-y-6">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
        <div className="h-96 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
        <span className="sr-only">Chargement de l’article…</span>
      </div>
    );
  }

  if (isError || !article) {
    return (
      <div className="max-w-5xl space-y-6">
        <Breadcrumb />
        <div role="alert" className="rounded-2xl border border-slate-200/80 bg-white px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">Article introuvable</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Il a peut-être été renommé ou retiré.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/help" className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Voir tous les guides</Link>
            <button type="button" onClick={() => setSupportOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><LifeBuoy size={15} aria-hidden />Contacter l’équipe</button>
          </div>
        </div>
        {support}
      </div>
    );
  }

  const showToc = body.headings.length >= 3;

  return (
    <div className="max-w-5xl space-y-6">
      <Breadcrumb category={article.category} />

      <div className={showToc ? 'grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_200px]' : ''}>
        <article className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] sm:p-10 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-100 sm:text-3xl">{article.title}</h1>
          {article.summary && <p className="mt-3 text-[15px] leading-7 text-slate-600 dark:text-slate-400">{article.summary}</p>}
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Mis à jour le <time dateTime={article.updatedAt}>{DATE.format(new Date(article.updatedAt))}</time> · {estimateReadingMinutes(article.body)} min de lecture
          </p>
          {/* body is sanitized by the API (knowledge-base/article-html.ts), safe to render directly; withHeadingAnchors only adds ids to <h2> */}
          <div
            className="mt-8 max-w-none border-t border-slate-100 pt-2 text-[15px] leading-7 text-slate-700 dark:border-slate-800 dark:text-slate-300
              [&_a]:font-medium [&_a]:text-violet-700 [&_a]:underline [&_a]:decoration-violet-200 [&_a]:underline-offset-2 [&_a]:hover:decoration-violet-500 dark:[&_a]:text-violet-300
              [&_blockquote]:my-5 [&_blockquote]:border-l-2 [&_blockquote]:border-violet-300 [&_blockquote]:bg-violet-50/50 [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:text-[14px] [&_blockquote]:text-slate-700
              dark:[&_blockquote]:border-violet-500/50 dark:[&_blockquote]:bg-violet-500/10 dark:[&_blockquote]:text-slate-300
              [&>:first-child]:mt-6 [&_h2]:mb-3 [&_h2]:mt-9 [&_h2]:scroll-mt-24 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-slate-950 dark:[&_h2]:text-slate-100
              [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-slate-900 dark:[&_h3]:text-slate-100
              [&_code]:break-words [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:text-[13px] dark:[&_code]:bg-slate-800
              [&_li]:ml-5 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_p]:my-3.5 [&_strong]:font-semibold [&_strong]:text-slate-900 dark:[&_strong]:text-slate-100 [&_ul]:list-disc [&_ul]:space-y-1.5"
            dangerouslySetInnerHTML={{ __html: body.html }}
          />
          <ArticleFooter article={article} onContact={() => setSupportOpen(true)} />
        </article>

        {/* Desktop only: on a phone the sections follow one another within a few scrolls, a contents box would only push them down. */}
        {showToc && (
          <nav aria-labelledby="toc-title" className="hidden lg:block">
            <div className="sticky top-6">
              <h2 id="toc-title" className="text-xs font-semibold text-slate-900 dark:text-slate-100">Sur cette page</h2>
              <ol className="mt-3 space-y-1 border-l border-slate-200 dark:border-slate-800">
                {body.headings.map((h) => (
                  <li key={h.id}><a href={`#${h.id}`} className="-ml-px block border-l border-transparent py-1 pl-3 text-[13px] leading-5 text-slate-500 outline-none hover:border-slate-400 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-100">{h.text}</a></li>
                ))}
              </ol>
            </div>
          </nav>
        )}
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-articles" className="px-1">
          <h2 id="related-articles" className="text-xs font-semibold text-slate-900 dark:text-slate-100">Dans la même catégorie</h2>
          <ul className="mt-2 grid grid-cols-1 gap-x-10 sm:grid-cols-2">
            {related.map((a) => (
              <li key={a.id}><Link href={articleHref(a)} className="block rounded-md py-2 text-sm text-slate-700 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:text-violet-300">{a.title}</Link></li>
            ))}
          </ul>
        </section>
      )}

      {support}
    </div>
  );
}
