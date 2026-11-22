'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { HelpCircle, Minus, Plus, RotateCcw } from 'lucide-react';
import { ANNUAL_MONTHS_OFFERED, BILLED_MONTHS_ANNUAL, MAX_EMPLOYEES, PRICING_PLANS, SLIDER_MAX, clampEmployees, estimatePrice, type BillingPeriod, type PriceEstimate, type PricingPlan } from '../../lib/pricing';
import { trackMarketingEvent } from '../../lib/marketing-analytics';
import { IncludeMark } from './IncludeMark';

const DEFAULT_EMPLOYEES = 100;
const DEFAULT_BILLING: BillingPeriod = 'monthly';
/** Quick-jump headcounts, from a small team to the self-serve ceiling of Entreprise: the slider covers the range continuously, these are the counts most worth one tap. */
const PRESETS = [10, 25, 50, 100, 250, 500, 1_000, 2_000];
/** Lines shown on a card; the full list lives in the comparison below. */
const CARD_LINES = 6;

const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });
const eur = (value: number) => (Number.isInteger(value) ? eur0 : eur2).format(value);
const count = new Intl.NumberFormat('fr-FR');

const segment = (active: boolean) => `rounded-full px-4 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`;

/** The three plans side by side for ONE headcount and ONE billing period. All arithmetic is lib/pricing.ts' (the engine Stripe's amount comes from): this renders it. */
export function PricingCalculator({ onAskAdvisor }: { onAskAdvisor: () => void }) {
  const [employees, setEmployees] = useState(DEFAULT_EMPLOYEES);
  const [billing, setBilling] = useState<BillingPeriod>(DEFAULT_BILLING);
  const sliderId = useId();
  const inputId = useId();

  const isDefault = employees === DEFAULT_EMPLOYEES && billing === DEFAULT_BILLING;
  const reset = () => { setEmployees(DEFAULT_EMPLOYEES); setBilling(DEFAULT_BILLING); };
  const rangeProgress = (Math.min(employees, SLIDER_MAX) / SLIDER_MAX) * 100;
  const estimates = PRICING_PLANS.map((plan) => ({ plan, estimate: estimatePrice(plan.id, employees, billing) }));

  return (
    <section id="calculateur" aria-labelledby="calculateur-titre">
      <div className="mx-auto max-w-[76rem] px-6 pb-20 pt-14 sm:pt-20">
        <h1 id="calculateur-titre" className="mx-auto max-w-3xl text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Des prix affichés, calculés pour votre équipe</h1>
        <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-7 text-slate-600">Indiquez le nombre de collaborateurs : les trois offres se recalculent. Le montant affiché est celui qui sera facturé.</p>

        {/* One band: the headcount (the only thing the price depends on) and the billing period. */}
        <div className="mx-auto mt-10 max-w-4xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
            <div>
              <label htmlFor={inputId} className="block text-sm font-semibold text-slate-900">Nombre de collaborateurs</label>
              <div className="mt-2 flex items-center gap-3">
                <button type="button" aria-label="Retirer un collaborateur" onClick={() => setEmployees((n) => clampEmployees(n - 1))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-300 text-slate-700 outline-none hover:border-slate-900 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400"><Minus size={16} aria-hidden /></button>
                <input
                  id={inputId}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_EMPLOYEES}
                  value={employees}
                  onChange={(e) => setEmployees(clampEmployees(Number(e.target.value)))}
                  className="h-11 w-28 rounded-lg border border-slate-300 bg-white text-center text-xl font-bold tabular-nums text-slate-900 outline-none focus-visible:border-violet-500 focus-visible:ring-2 focus-visible:ring-violet-300 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button type="button" aria-label="Ajouter un collaborateur" onClick={() => setEmployees((n) => clampEmployees(n + 1))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-300 text-slate-700 outline-none hover:border-slate-900 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400"><Plus size={16} aria-hidden /></button>
                <button type="button" onClick={reset} disabled={isDefault} aria-label="Réinitialiser la configuration" title="Réinitialiser" className="ml-1 flex h-9 w-9 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:pointer-events-none disabled:opacity-0"><RotateCcw size={14} aria-hidden /></button>
              </div>
              <label htmlFor={sliderId} className="sr-only">Curseur du nombre de collaborateurs</label>
              <input id={sliderId} type="range" min={1} max={SLIDER_MAX} step={1} value={Math.min(employees, SLIDER_MAX)} onChange={(e) => setEmployees(clampEmployees(Number(e.target.value)))} style={{ '--range-progress': `${rangeProgress}%` } as React.CSSProperties} className="pricing-range mt-5" />
            </div>

            <div>
              <p id="billing-label" className="text-sm font-semibold text-slate-900">Facturation</p>
              <div role="group" aria-labelledby="billing-label" className="mt-2 inline-flex items-center gap-1 rounded-full border border-slate-300 p-1">
                <button type="button" aria-pressed={billing === 'monthly'} onClick={() => setBilling('monthly')} className={segment(billing === 'monthly')}>Mensuelle</button>
                <button type="button" aria-pressed={billing === 'annual'} onClick={() => setBilling('annual')} className={segment(billing === 'annual')}>Annuelle <span className={billing === 'annual' ? 'text-emerald-300' : 'text-emerald-700'}>· {ANNUAL_MONTHS_OFFERED} mois offerts</span></button>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Effectifs courants">
            {PRESETS.map((n) => (
              <button key={n} type="button" aria-pressed={employees === n} onClick={() => setEmployees(n)} className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${employees === n ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:border-slate-400 hover:text-slate-900'}`}>{count.format(n)}</button>
            ))}
          </div>
        </div>

        {/* The three plans. Equal size and equal structure; Pro is the recommended one (ring), Entreprise is set apart by a darker outline, not by size. */}
        <div aria-live="polite" className="mt-10 grid gap-6 lg:grid-cols-3">
          {estimates.map(({ plan, estimate }, index) => (
            <PlanCard key={plan.id} plan={plan} estimate={estimate} employees={employees} billing={billing} previous={index > 0 ? { name: estimates[index - 1].plan.name, estimate: estimates[index - 1].estimate } : null} />
          ))}
        </div>

        <ul className="mx-auto mt-8 flex max-w-4xl flex-wrap justify-center gap-x-8 gap-y-2 text-center text-sm text-slate-600">
          <li>Essai de 14 jours, sans carte bancaire</li>
          <li>Résiliable à la fin de la période payée</li>
          <li>Prix hors taxes, TVA ajoutée au paiement</li>
        </ul>

        <button type="button" onClick={onAskAdvisor} className="mx-auto mt-6 flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400">
          <HelpCircle size={15} aria-hidden />Besoin d’aide pour choisir ? Répondez à 4 questions
        </button>
      </div>
    </section>
  );
}

function PlanCard({ plan, estimate, employees, billing, previous }: { plan: PricingPlan; estimate: PriceEstimate; employees: number; billing: BillingPeriod; previous: { name: string; estimate: PriceEstimate } | null }) {
  const isEnterprise = plan.id === 'entreprise';
  const delta = previous && !previous.estimate.quoteOnly && !estimate.quoteOnly ? estimate.displayMonthly - previous.estimate.displayMonthly : null;
  const signupHref = `/signup?plan=${plan.id}&employees=${employees}&billing=${billing}`;
  const lines = plan.includes.slice(0, CARD_LINES);
  const hidden = plan.includes.length - lines.length;

  return (
    <article aria-labelledby={`plan-${plan.id}`} className={`relative flex flex-col rounded-2xl bg-white p-7 ${plan.highlight ? 'border border-violet-500 ring-2 ring-violet-500/20' : isEnterprise ? 'border border-slate-900' : 'border border-slate-200'}`}>
      {plan.highlight && <span className="absolute -top-3 left-7 rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white">Recommandé</span>}
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">{plan.role}</p>
      <h2 id={`plan-${plan.id}`} className="mt-1 text-2xl font-bold text-slate-900">{plan.name}</h2>
      <p className="mt-2 min-h-[4.5rem] text-sm leading-6 text-slate-600">{plan.tagline}</p>

      <div className="mt-5 border-t border-slate-100 pt-5">
        {estimate.quoteOnly ? (
          <>
            <p className="text-3xl font-bold tracking-tight text-slate-900">Sur devis</p>
            <p className="mt-2 text-sm leading-6 text-slate-600">Au-delà de {count.format(estimate.ceiling)} collaborateurs, {plan.name} n’a plus de prix affiché : le tarif se construit avec vous (volume, conditions de contrat).</p>
          </>
        ) : (
          <>
            <p className="flex items-baseline gap-2">
              <span key={estimate.displayMonthly} className="lx-pop text-4xl font-bold tabular-nums tracking-tight text-slate-900">{eur(estimate.displayMonthly)}</span>
              <span className="text-sm text-slate-600">HT par mois</span>
            </p>
            <p className="mt-1 text-sm text-slate-600">
              pour {count.format(employees)} collaborateur{employees > 1 ? 's' : ''}, soit {eur2.format(estimate.perEmployeePerMonth)} chacun
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {billing === 'monthly' ? `Facturé ${eur(estimate.chargePerCycle)} HT chaque mois` : `Facturé ${eur(estimate.chargePerCycle)} HT une fois par an (${BILLED_MONTHS_ANNUAL} mois pour 12 de service)`}
            </p>
            {billing === 'annual' && estimate.annualSavings > 0 && <p className="mt-2 inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">Vous économisez {eur(estimate.annualSavings)} HT par an</p>}
            {delta !== null && delta > 0
              ? <p className="mt-2 text-sm font-medium text-slate-700">+ {eur(delta)} par mois par rapport à {previous!.name}</p>
              : !previous && <p aria-hidden className="mt-2 select-none text-sm">&nbsp;</p>}

            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-sm font-semibold text-violet-700 outline-none marker:hidden hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">Voir le détail du calcul</span><span className="hidden group-open:inline">Masquer le détail du calcul</span>
              </summary>
              <div className="mt-2 space-y-1 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                {estimate.lines.map((l) => <p key={l.from}>{l.from === l.to ? l.from : `${l.from} à ${l.to}`} : {l.count} × {eur2.format(l.perEmployee)} = {eur2.format(l.subtotal)}</p>)}
                {estimate.minimumApplied && <p className="font-medium text-slate-800">Minimum mensuel de {eur(plan.minimum)} HT appliqué.</p>}
                <p>Sur 12 mois de service : {eur(estimate.annualTotal)} HT.</p>
              </div>
            </details>
          </>
        )}
      </div>

      {estimate.quoteOnly ? (
        <Link href="/contact?sujet=devis" onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, employees, billing })} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-800 outline-none hover:border-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400">Demander un devis</Link>
      ) : (
        <Link href={signupHref} onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, employees, billing })} className={`mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full px-6 py-3 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${plan.highlight ? 'bg-violet-600 text-white hover:bg-violet-500' : isEnterprise ? 'bg-slate-900 text-white hover:bg-slate-700' : 'border border-slate-300 bg-white text-slate-800 hover:border-slate-900'}`}>{plan.cta.label}</Link>
      )}

      <ul className="mt-6 space-y-2.5 text-sm leading-6 text-slate-700">
        {lines.map((item) => <li key={item} className="flex gap-3"><IncludeMark item={item} />{item}</li>)}
      </ul>
      {hidden > 0 && <a href="#comparatif" className="mt-3 text-sm font-semibold text-violet-700 hover:underline">+ {hidden} autres inclus : voir le comparatif</a>}
    </article>
  );
}
