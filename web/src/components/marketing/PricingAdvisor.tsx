'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Check, RotateCcw, Sparkles } from 'lucide-react';
import { planById, type PlanId } from '../../lib/pricing';
import { ADVISOR_QUESTIONS, recommendPlan } from '../../lib/plan-advisor';
import { trackMarketingEvent } from '../../lib/marketing-analytics';

const EMPTY_ANSWERS: (PlanId | undefined)[] = ADVISOR_QUESTIONS.map(() => undefined);

/**
 * "Quelle offre vous correspond ?" — a short questionnaire (every question maps to a real difference
 * between Essentiel and Pro, see plan-advisor.ts). Only ever rendered once requested, via the
 * calculator's own discreet button (see PricingTools.tsx) — for someone who doesn't want to read the
 * full comparison table line by line, three questions reach the same conclusion faster, but it's never
 * forced on the majority who already know which plan they want.
 */
export function PricingAdvisor() {
  const [answers, setAnswers] = useState<(PlanId | undefined)[]>(EMPTY_ANSWERS);
  const recommendation = recommendPlan(answers);
  const answeredCount = answers.filter((a) => a !== undefined).length;
  const reset = () => setAnswers(EMPTY_ANSWERS);

  useEffect(() => {
    if (recommendation) trackMarketingEvent('pricing_advisor_completed', { plan: recommendation });
  }, [recommendation]);

  const answer = (index: number, plan: PlanId) => {
    setAnswers((prev) => prev.map((a, i) => (i === index ? plan : a)));
  };

  return (
    <section id="conseil" aria-labelledby="conseil-titre" className="scroll-mt-24 bg-gradient-to-b from-white via-violet-50/40 to-white">
      <div className="mx-auto max-w-3xl px-6 py-24">
        <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-violet-600">Aide au choix</p>
        <h2 id="conseil-titre" className="mt-3 text-center text-3xl font-bold tracking-tight text-slate-900">Quelle offre vous correspond ?</h2>
        <p className="mx-auto mt-4 max-w-xl text-center text-sm text-slate-600">Trois questions, pour une recommandation immédiate — sans avoir à lire tout le comparatif.</p>

        {recommendation ? (
          <div key={recommendation} className="lx-pop mt-12 rounded-3xl border border-violet-300 bg-gradient-to-b from-violet-50 to-white p-8 text-center shadow-xl shadow-violet-600/10 sm:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3.5 py-1 text-xs font-semibold text-white"><Sparkles size={13} aria-hidden />Notre recommandation</span>
            <p className="mt-5 text-3xl font-bold tracking-tight text-slate-900">Humely {planById(recommendation).name}</p>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">{planById(recommendation).tagline}</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href={`/signup?plan=${recommendation}`} className="inline-flex items-center justify-center gap-2 rounded-full bg-violet-600 px-7 py-3 font-semibold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500">Essayer {planById(recommendation).name} 14 jours<ArrowRight size={16} aria-hidden /></Link>
              <a href="#calculateur" className="inline-flex items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3 font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700">Voir le prix exact</a>
            </div>
            <button type="button" onClick={reset} className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400">
              <RotateCcw size={12} aria-hidden />Refaire le test
            </button>
          </div>
        ) : (
          <div className="mt-12 space-y-4">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-violet-500 transition-[width] duration-500 ease-out" style={{ width: `${(answeredCount / ADVISOR_QUESTIONS.length) * 100}%` }} />
            </div>
            {ADVISOR_QUESTIONS.map((q, i) => (
              <div key={q.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="flex items-start gap-2.5 text-sm font-semibold text-slate-900">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">{i + 1}</span>
                  {q.question}
                </p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const selected = answers[i] === opt.plan;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => answer(i, opt.plan)}
                        className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${selected ? 'border-violet-400 bg-violet-50 text-violet-900' : 'border-slate-200 text-slate-600 hover:border-violet-200 hover:bg-violet-50/40'}`}
                      >
                        <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-violet-600 bg-violet-600' : 'border-slate-300 bg-white'}`}>
                          {selected && <Check size={11} aria-hidden className="text-white" />}
                        </span>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
