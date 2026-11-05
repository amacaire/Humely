"use client";

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LifeBuoy, Search, X } from 'lucide-react';
import { Fragment, Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { START_CATEGORY } from '../../../lib/help-categories';
import { highlightSegments, searchArticles } from '../../../lib/help-search';
import { articleHref, categoryAnchor, type HelpArticle } from '../../../lib/help-article';
import { SupportDialog } from '../../../components/help/SupportDialog';

const surface = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900';
const indexLink = 'flex gap-2.5 rounded-md py-2 text-sm leading-5 text-slate-700 outline-none transition-colors hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 sm:py-1.5 dark:text-slate-300 dark:hover:text-violet-300';

/** The matching words of a result, highlighted — plain text segments, never HTML. */
function Highlighted({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightSegments(text, query).map((s, i) => (s.match
        ? <mark key={i} className="rounded-sm bg-violet-100 px-px text-inherit dark:bg-violet-500/25">{s.text}</mark>
        : <Fragment key={i}>{s.text}</Fragment>))}
    </>
  );
}

/**
 * Every guide, grouped by theme in the product's order — 17 titles read faster than 8 category cards that each need a click.
 * "Prise en main" comes first: its overview, then its steps numbered as the overview numbers them.
 */
function GuideIndex({ articles }: { articles: HelpArticle[] }) {
  const groups = useMemo(() => {
    const byCategory = new Map<string, HelpArticle[]>();
    for (const a of articles) byCategory.set(a.category, [...(byCategory.get(a.category) ?? []), a]);
    return Array.from(byCategory.entries());
  }, [articles]);

  return (
    <div className={`${surface} px-6 py-7 sm:px-8`}>
      <div className="columns-1 gap-x-12 md:columns-2 xl:columns-3">
        {groups.map(([category, items]) => {
          const anchor = categoryAnchor(category);
          const [overview, ...steps] = items;
          return (
            <section key={category} id={anchor} aria-labelledby={`${anchor}-title`} className="mb-7 break-inside-avoid scroll-mt-24 last:mb-0">
              <h2 id={`${anchor}-title`} className="text-[13px] font-semibold text-slate-950 dark:text-slate-100">{category}</h2>
              {category === START_CATEGORY ? (
                <>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Dans l’ordre, jusqu’à votre première simulation.</p>
                  <ul className="mt-2"><li><Link href={articleHref(overview)} className={`${indexLink} font-medium`}>{overview.title}</Link></li></ul>
                  <ol>
                    {steps.map((a, i) => (
                      <li key={a.id}>
                        <Link href={articleHref(a)} className={indexLink}>
                          <span aria-hidden className="w-3 shrink-0 tabular-nums text-slate-500 dark:text-slate-400">{i + 1}</span>
                          <span>{a.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <ul className="mt-2">
                  {items.map((a) => <li key={a.id}><Link href={articleHref(a)} className={indexLink}>{a.title}</Link></li>)}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function HelpCenter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The query lives in the URL (?q=): coming back from an article with the browser's Back button finds the results again.
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportDraft, setSupportDraft] = useState('');
  const { data: articles = [], isLoading, isError, refetch } = useQuery<HelpArticle[]>({ queryKey: ['help-center'], queryFn: () => apiFetch('/help-center') });

  const term = query.trim();
  const hits = useMemo(() => (term ? searchArticles(articles, term) : []), [articles, term]);

  // Native replaceState: Next syncs it with useSearchParams, without a server round trip or a new history entry per keystroke.
  useEffect(() => {
    if ((params.get('q') ?? '') === term) return;
    window.history.replaceState(null, '', term ? `${pathname}?q=${encodeURIComponent(term)}` : pathname);
  }, [term, params, pathname]);

  // Enter opens the best answer.
  function openFirst(event: FormEvent) {
    event.preventDefault();
    if (hits[0]) router.push(articleHref(hits[0].article));
  }
  function contact(draft = '') {
    setSupportDraft(draft);
    setSupportOpen(true);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Centre d’aide</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">Guides pas à pas pour configurer Humely, lancer vos campagnes et lire vos résultats.</p>
        </div>
        <button type="button" onClick={() => contact()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
          <LifeBuoy size={15} aria-hidden />Contacter l’équipe
        </button>
      </header>

      <form role="search" onSubmit={openFirst} className="relative">
        <Search size={17} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un guide : SMTP, import CSV, signalement…"
          aria-label="Rechercher dans le centre d’aide"
          aria-controls="help-results"
          enterKeyHint="search"
          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-11 text-sm text-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)] outline-none placeholder:text-slate-400 focus:border-violet-300 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche" className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800">
            <X size={15} aria-hidden />
          </button>
        )}
      </form>

      {/* Announced to screen readers while searching: how many guides match. */}
      <p aria-live="polite" className="sr-only">{term && !isLoading ? `${hits.length} résultat${hits.length > 1 ? 's' : ''}` : ''}</p>

      {isLoading && (
        <div role="status" className={`${surface} h-80 animate-pulse motion-reduce:animate-none`}><span className="sr-only">Chargement des guides…</span></div>
      )}

      {isError && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          Les guides n’ont pas pu être chargés. <button type="button" onClick={() => void refetch()} className="font-semibold underline underline-offset-2">Réessayer</button>
        </div>
      )}

      {!isLoading && !isError && !term && (articles.length > 0 ? <GuideIndex articles={articles} /> : (
        <div className={`${surface} px-6 py-10 text-center`}>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucun guide publié pour le moment.</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">L’équipe Humely répond à vos questions en attendant.</p>
        </div>
      ))}

      {!isLoading && !isError && term && (
        <section id="help-results" aria-labelledby="results-title" className={surface}>
          <h2 id="results-title" className="border-b border-slate-100 px-6 py-3 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {hits.length > 0 ? `${hits.length} guide${hits.length > 1 ? 's' : ''} pour « ${term} »` : `Aucun guide pour « ${term} »`}
          </h2>
          {hits.length > 0 ? (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {hits.map(({ article, excerpt }) => (
                <li key={article.id}>
                  <Link href={articleHref(article)} className="block px-6 py-4 outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:hover:bg-slate-800/60 dark:focus-visible:bg-slate-800/60">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100"><Highlighted text={article.title} query={term} /></span>
                    {(excerpt ?? article.summary) && <span className="mt-1 line-clamp-2 block text-sm leading-6 text-slate-600 dark:text-slate-400"><Highlighted text={excerpt ?? article.summary ?? ''} query={term} /></span>}
                    <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400">{article.category}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-6 py-8">
              <p className="text-sm text-slate-600 dark:text-slate-400">Essayez un mot plus général (« campagne », « formation », « rapport »), ou posez directement votre question.</p>
              <button type="button" onClick={() => contact(`Je cherche : ${term}\n\n`)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">
                <LifeBuoy size={15} aria-hidden />Poser la question à l’équipe Humely
              </button>
            </div>
          )}
        </section>
      )}

      {supportOpen && <SupportDialog open onClose={() => setSupportOpen(false)} initialMessage={supportDraft} />}
    </div>
  );
}

/**
 * The help centre's home: a search over every guide (title, summary and body, accents ignored — lib/help-search.ts) and the
 * full index of guides by theme. Guides come from the repository (api/src/knowledge-base/help-center/content.ts), in reading order.
 */
export default function HelpCenterPage() {
  // useSearchParams needs a Suspense boundary in the App Router.
  return <Suspense fallback={null}><HelpCenter /></Suspense>;
}
