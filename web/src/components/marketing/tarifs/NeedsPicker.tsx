'use client';

import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { ADVISOR_QUESTIONS, recommendPlan } from '../../../lib/plan-advisor';
import { planById, type PlanId } from '../../../lib/pricing';
import { trackMarketingEvent } from '../../../lib/marketing-analytics';

const EMPTY: (PlanId | undefined)[] = ADVISOR_QUESTIONS.map(() => undefined);
const WHY: Record<PlanId, string> = {
  essentiel: 'Vos réponses décrivent une sensibilisation que vous menez vous-même : Essentiel couvre les simulations, les formations et le score global.',
  pro: 'Vous voulez que le suivi se fasse sans vous et savoir où agir : c’est ce que Pro ajoute à Essentiel.',
  entreprise: 'Vous devez encadrer les accès de votre équipe et tracer ce qui est fait : ce sont les fonctions propres à Entreprise.',
};

/**
 * Optional: four questions, each mapped to a real difference between the offers (lib/plan-advisor.ts, unit-tested).
 * The headcount is never asked: the needs decide.
 */
export function NeedsPicker() {
  const [answers, setAnswers] = useState(EMPTY);
  const base = useId();
  const result = recommendPlan(answers);
  const done = answers.filter(Boolean).length;

  useEffect(() => { if (result) trackMarketingEvent('pricing_advisor_completed', { plan: result }); }, [result]);

  return (
    <div className="rounded-[22px] bg-white p-5 ring-1 ring-hairline sm:p-8">
      <div className="flex items-baseline justify-between gap-4">
        <p className="hm-eyebrow text-slate-500">Quatre questions, facultatives</p>
        <p className="font-mono text-[12px] text-slate-500" aria-live="polite">{done}/{ADVISOR_QUESTIONS.length}</p>
      </div>
      <ol className="mt-5 space-y-6">
        {ADVISOR_QUESTIONS.map((q, i) => (
          <li key={q.id}>
            <fieldset>
              <legend className="text-[15.5px] font-semibold leading-6 text-ink"><span className="mr-2 font-mono text-[12px] text-violet-700">{i + 1}</span>{q.question}</legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {q.options.map((o) => {
                  const on = answers[i] === o.plan;
                  const id = `${base}-${q.id}-${o.plan}`;
                  return (
                    <label key={o.plan} htmlFor={id} className={`flex cursor-pointer gap-3 rounded-xl p-3.5 text-[14px] leading-5 ring-1 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-600 ${on ? 'bg-violet-50 text-ink ring-violet-400' : 'text-slate-700 ring-hairline hover:ring-violet-300'}`}>
                      <input id={id} type="radio" name={`${base}-${q.id}`} checked={on} onChange={() => setAnswers((a) => a.map((x, j) => (j === i ? o.plan : x)))} className="mt-0.5 h-4 w-4 shrink-0 accent-violet-700" />
                      {o.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      <div aria-live="polite">
        {result && (
          <div key={result} className="hm-matrix-in mt-7 flex flex-col gap-4 rounded-2xl bg-ink p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-300">L’offre qui correspond</p>
              <p className="mt-1 text-[1.5rem] font-semibold tracking-[-0.03em]">{planById(result).name}</p>
              <p className="mt-1 max-w-[52ch] text-[14px] leading-6 text-white/75">{WHY[result]}</p>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              <Link href="#offres" className="hm-btn hm-btn-primary">Voir le prix <ArrowRight size={16} aria-hidden /></Link>
              <button type="button" onClick={() => setAnswers(EMPTY)} className="inline-flex items-center gap-1.5 text-[13px] text-white/70 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-violet-300"><RotateCcw size={13} aria-hidden />Recommencer</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
