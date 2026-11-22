'use client';

import { Check, ChevronDown, Minus } from 'lucide-react';
import { FEATURE_CATEGORIES, type FeatureValue } from '../../lib/pricing';

const PLANS = [
  { id: 'essentiel', name: 'Essentiel' },
  { id: 'pro', name: 'Pro' },
  { id: 'entreprise', name: 'Entreprise' },
] as const;

function Cell({ value }: { value: FeatureValue }) {
  if (value === true) return <Check size={18} aria-label="Inclus" className="mx-auto text-violet-600" />;
  if (value === false) return <Minus size={18} aria-label="Non inclus" className="mx-auto text-slate-400" />;
  return <span className="text-xs font-semibold leading-4 text-emerald-800">{value}</span>;
}

/**
 * The detailed comparison, grouped by category (the Humely products plus the cross-cutting groups). Each category is a collapsible `<details>`.
 * From `sm` up a row is a grid with one column per plan. Below it a row is the label on top and the three plans listed under it, each with its own
 * value: three narrow columns cannot hold "Disponible à la commercialisation" or "1 000 requêtes par mois" on a phone, and a horizontally scrolled
 * table hides the plan you are comparing against. Both layouts are in the markup; only one is displayed (the other is display:none, so a screen reader never reads twice).
 */
export function PricingComparisonTable() {
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><Check size={13} aria-hidden className="text-violet-600" />Inclus</span>
        <span className="flex items-center gap-1.5"><Minus size={13} aria-hidden className="text-slate-400" />Non inclus</span>
        <span>Texte = précision sur ce qui est inclus</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="hidden grid-cols-[1fr_repeat(3,7rem)] items-center gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-700 sm:grid">
          <span>Fonctionnalité</span>
          {PLANS.map((p) => <span key={p.id} className={`text-center ${p.id === 'pro' ? 'rounded-md bg-violet-100 py-1 text-violet-800' : ''}`}>{p.name}</span>)}
        </div>

        <div className="divide-y divide-slate-100">
          {FEATURE_CATEGORIES.map((category, i) => (
            <details key={category.id} open={i === 0} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400">
                {category.label}
                <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-600 transition-transform group-open:rotate-180" />
              </summary>
              <div className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/40">
                {category.rows.map((row) => (
                  <div key={row.label} className="px-5 py-3 text-sm sm:grid sm:grid-cols-[1fr_repeat(3,7rem)] sm:items-center sm:gap-3">
                    <span className="min-w-0">
                      <span className="block text-slate-800">{row.label}</span>
                      {row.hint && <span className="mt-0.5 block text-xs leading-4 text-slate-600">{row.hint}</span>}
                    </span>
                    {PLANS.map((p) => (
                      <span key={p.id} className={`hidden rounded-md py-1.5 text-center sm:block ${p.id === 'pro' ? 'bg-violet-50/60' : ''}`}><Cell value={row[p.id]} /></span>
                    ))}
                    <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-xs sm:hidden">
                      {PLANS.map((p) => (
                        <div key={p.id} className="rounded-lg border border-slate-200 bg-white px-1 py-2">
                          <dt className="font-semibold text-slate-600">{p.name}</dt>
                          <dd className="mt-1 flex min-h-[1.25rem] items-center justify-center"><Cell value={row[p.id]} /></dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
