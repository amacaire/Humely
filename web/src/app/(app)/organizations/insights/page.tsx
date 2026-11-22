"use client";

import Link from 'next/link';
import { useState } from 'react';
import { BarChart3, Loader2, Send, Sparkles } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { BAND_SHORT, BAND_TONE, type AssistantAnswer, type BenchmarkResponse } from '../../../../lib/portfolio-advanced';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const TONE = { good: 'text-emerald-800 dark:text-emerald-300', ok: 'text-slate-800 dark:text-slate-200', weak: 'text-amber-800 dark:text-amber-300', bad: 'text-rose-700 dark:text-rose-300' } as const;
const DEFAULT_SUGGESTIONS = ['Quels clients se dégradent ?', 'Quels clients ont le risque le plus élevé ?', 'Quels clients cliquent le plus ?', 'Quels clients ont une formation en retard ?', 'Qui a un paiement en retard ou un essai qui se termine ?', 'Quels clients sont à traiter en priorité ?', 'Quels clients s’améliorent ?', 'Fais-moi un résumé du portefeuille'];

/**
 * "Analyse" — an anonymised comparison between your clients, and an assistant to question the portfolio. The comparison shows only AGGREGATES (quartiles of the
 * others, hidden below five); no client is ever shown another client's figure. The assistant answers a closed list of questions from your own figures, on the
 * server: it is not a language model and no client data leaves for a third party.
 */
export default function InsightsPage() {
  const bench = useQuery<BenchmarkResponse>({ queryKey: ['portfolio-benchmark'], queryFn: () => apiFetch('/portfolio/benchmark') });
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<AssistantAnswer[]>([]);
  const ask = useMutation({ mutationFn: (q: string) => apiFetch<AssistantAnswer>('/portfolio/assistant', { method: 'POST', body: JSON.stringify({ question: q }) }), onSuccess: (a) => { setHistory((h) => [a, ...h].slice(0, 6)); setQuestion(''); } });
  const suggestions = history[0]?.suggestions ?? DEFAULT_SUGGESTIONS;
  const metrics = bench.data?.aggregates ?? [];

  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Analyse du portefeuille</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Comparer vos clients entre eux, et poser des questions à vos chiffres.</p>
      </div>
      <PortfolioNav />

      <section aria-labelledby="assistant-title" className={card}>
        <h3 id="assistant-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Sparkles size={15} aria-hidden />Assistant d’analyse</h3>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Il répond à partir de vos chiffres, sans envoyer de donnée à un service externe. Il comprend une liste de questions précises ; pour le reste, il vous dit ce qu’il sait faire.</p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (question.trim()) ask.mutate(question.trim()); }}>
          <label htmlFor="assistant-q" className="sr-only">Votre question</label>
          <input id="assistant-q" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="Quels clients se dégradent ?" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900" />
          <button type="submit" disabled={!question.trim() || ask.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{ask.isPending ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Send size={13} aria-hidden />}Demander</button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Questions suggérées">{suggestions.map((s) => <button key={s} type="button" onClick={() => ask.mutate(s)} disabled={ask.isPending} className="min-h-9 rounded-full border border-slate-200 px-3 text-xs font-medium text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{s}</button>)}</div>
        {ask.isError && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">La question n’a pas pu être traitée.</p>}
        <div aria-live="polite" className="mt-3 space-y-3">
          {history.map((a, i) => (
            <article key={`${a.question}-${i}`} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">« {a.question} »</p>
              <h4 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{a.title}</h4>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{a.summary}</p>
              {a.rows.length > 0 && <ol className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">{a.rows.map((r) => <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5"><Link href={`/organizations/${r.id}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{r.name}</Link><span className="text-xs text-slate-700 dark:text-slate-300">{r.detail}</span></li>)}</ol>}
              {a.total > a.rows.length && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">… et {a.total - a.rows.length} autre{a.total - a.rows.length > 1 ? 's' : ''}.</p>}
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="bench-title" className={card}>
        <h3 id="bench-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><BarChart3 size={15} aria-hidden />Comparaison entre clients (anonymisée)</h3>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Chaque client est situé par rapport aux <strong>autres</strong> : jamais le chiffre d’un autre client, seulement la répartition de l’ensemble. Sous {bench.data?.minPeers ?? 5} clients mesurés, aucun chiffre n’est montré : il désignerait quelqu’un.</p>
        {bench.isLoading ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
          : !bench.data || bench.data.clients === 0 ? <div className="mt-3"><EmptyState icon={BarChart3} title="Rien à comparer" description="Aucun client actif dont vous puissiez lire le risque." /></div>
          : (
            <>
              <div className="relative mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800" tabIndex={0} role="region" aria-label="Répartition de chaque indicateur">
                <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                  <caption className="sr-only">Quartiles de chaque indicateur sur l’ensemble des clients mesurés</caption>
                  <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400"><th scope="col" className="px-3 py-2">Indicateur</th><th scope="col" className="px-3 py-2 text-right">Clients</th><th scope="col" className="px-3 py-2 text-right">Quart bas</th><th scope="col" className="px-3 py-2 text-right">Médiane</th><th scope="col" className="px-3 py-2 text-right">Quart haut</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {metrics.map((m) => <tr key={m.key}><th scope="row" className="px-3 py-2 text-left font-normal text-slate-900 dark:text-slate-100">{m.label}<span className="block text-[11px] text-slate-500 dark:text-slate-400">{m.lowerIsBetter ? 'plus bas = mieux' : 'plus haut = mieux'}</span></th><td className="px-3 py-2 text-right tabular-nums">{m.n}</td>{m.suppressed ? <td colSpan={3} className="px-3 py-2 text-right text-xs text-slate-600 dark:text-slate-400">Masqué : moins de {bench.data!.minPeers} clients mesurés</td> : <><td className="px-3 py-2 text-right tabular-nums">{m.p25}</td><td className="px-3 py-2 text-right font-semibold tabular-nums">{m.median}</td><td className="px-3 py-2 text-right tabular-nums">{m.p75}</td></>}</tr>)}
                  </tbody>
                </table>
              </div>
              <div className="relative mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800" tabIndex={0} role="region" aria-label="Position de chaque client">
                <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                  <caption className="sr-only">Position de chaque client par rapport aux autres, pour le risque, les clics, les signalements et les formations</caption>
                  <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400"><th scope="col" className="px-3 py-2">Client</th>{metrics.map((m) => <th key={m.key} scope="col" className="px-3 py-2">{m.label}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {bench.data.positions.map((p) => <tr key={p.id}><th scope="row" className="px-3 py-2 text-left font-normal"><Link href={`/organizations/${p.id}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{p.name}</Link></th>{metrics.map((m) => { const b = p.bands[m.key]; return <td key={m.key} className={`px-3 py-2 text-xs font-semibold ${b ? TONE[BAND_TONE[b.band] ?? 'ok'] : 'text-slate-500 dark:text-slate-400'}`}>{b ? BAND_SHORT[b.band] : '—'}</td>; })}</tr>)}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </section>
    </div>
  );
}
