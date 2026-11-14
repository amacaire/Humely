'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { Check, HelpCircle, Minus, Plus, RotateCcw } from 'lucide-react';
import { ANNUAL_MONTHS_OFFERED, BILLED_MONTHS_ANNUAL, ENTERPRISE_PLAN, MAX_EMPLOYEES, PRICING_PLANS, SLIDER_MAX, clampEmployees, estimatePrice, type BillingPeriod } from '../../lib/pricing';
import { trackMarketingEvent } from '../../lib/marketing-analytics';
import { IncludeMark } from './IncludeMark';

const DEFAULT_EMPLOYEES = 25;
const DEFAULT_BILLING: BillingPeriod = 'monthly';
/** Quick-jump headcounts spanning a very small team to a mid-size one — the slider still covers the
 * full range continuously, these are just the counts a visitor is most likely to want in one tap. */
const PRESETS = [10, 25, 50, 100, 250, 500];

const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 });

/**
 * The pricing calculator at the heart of /tarification: one shared headcount + billing-period
 * configuration, two result cards (one per plan) computed from it side by side, so a prospect sees
 * both offers at their own real headcount instead of generic examples. All the arithmetic lives in
 * lib/pricing.ts — this component only renders it. Its own heading is the page's h1: /tarification has
 * no separate hero section above it.
 */
export function PricingCalculator({ onAskAdvisor }: { onAskAdvisor: () => void }) {
  const [employees, setEmployees] = useState(DEFAULT_EMPLOYEES);
  const [billing, setBilling] = useState<BillingPeriod>(DEFAULT_BILLING);
  const sliderId = useId();
  const inputId = useId();

  const isDefault = employees === DEFAULT_EMPLOYEES && billing === DEFAULT_BILLING;
  const reset = () => { setEmployees(DEFAULT_EMPLOYEES); setBilling(DEFAULT_BILLING); };
  const rangeProgress = (Math.min(employees, SLIDER_MAX) / SLIDER_MAX) * 100;

  return (
    <section id="calculateur" aria-labelledby="calculateur-titre" className="relative overflow-hidden">
      {/* Decorative only — kept out of the content wrapper below so its own `relative` stacking
          context (not DOM order alone) guarantees every real element paints above these, however
          far down the section their blur radius happens to reach. */}
      <div aria-hidden className="marketing-blob pointer-events-none absolute -left-24 -top-10 h-80 w-80 rounded-full bg-indigo-200/40 blur-3xl" />
      <div aria-hidden className="marketing-blob pointer-events-none absolute -right-20 top-20 h-80 w-80 rounded-full bg-amber-200/50 blur-3xl" />

      <div className="relative mx-auto max-w-[76rem] px-6 pb-24 pt-16 sm:pt-24">
        <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-violet-600">Calculateur</p>
        <h1 id="calculateur-titre" className="mt-3 text-center text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Combien coûterait Humely pour votre équipe ?</h1>
        <p className="mx-auto mt-4 max-w-2xl text-center text-sm text-slate-600">Indiquez votre effectif : les deux offres se mettent à jour instantanément, pour que vous puissiez les comparer à votre propre taille d’organisation.</p>

        {/* Controls — one unified band, as wide as the two plan cards below, kept to the three things
            that actually matter: the headcount, the slider to adjust it quickly, and the billing period. */}
        <div className="relative mt-12 overflow-hidden rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50/60 p-6 shadow-xl shadow-violet-900/5 sm:p-10">
          <button
            type="button"
            onClick={reset}
            disabled={isDefault}
            title="Réinitialiser la configuration"
            aria-label="Réinitialiser la configuration"
            className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-full text-slate-600 outline-none transition-colors hover:bg-white hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:pointer-events-none disabled:opacity-0"
          >
            <RotateCcw size={14} aria-hidden />
          </button>

          <label htmlFor={inputId} className="block text-center text-xs font-bold uppercase tracking-wide text-violet-600">Nombre de collaborateurs</label>

          <div className="mt-4 flex items-center justify-center gap-4 sm:gap-6">
            <button type="button" aria-label="Retirer un collaborateur" onClick={() => setEmployees((n) => clampEmployees(n - 1))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-700 shadow-sm outline-none transition-transform hover:scale-105 hover:border-violet-300 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 active:scale-95">
              <Minus size={18} aria-hidden />
            </button>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_EMPLOYEES}
              value={employees}
              onChange={(e) => setEmployees(clampEmployees(Number(e.target.value)))}
              className="w-28 shrink-0 border-0 bg-transparent text-center text-5xl font-extrabold tracking-tight text-slate-900 outline-none [appearance:textfield] focus:ring-0 sm:w-32 sm:text-6xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button type="button" aria-label="Ajouter un collaborateur" onClick={() => setEmployees((n) => clampEmployees(n + 1))} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-violet-200 bg-white text-violet-700 shadow-sm outline-none transition-transform hover:scale-105 hover:border-violet-300 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 active:scale-95">
              <Plus size={18} aria-hidden />
            </button>
          </div>

          <div className="mx-auto mt-7 max-w-xl">
            <label htmlFor={sliderId} className="sr-only">Curseur du nombre de collaborateurs</label>
            <input
              id={sliderId}
              type="range"
              min={1}
              max={SLIDER_MAX}
              step={1}
              value={Math.min(employees, SLIDER_MAX)}
              onChange={(e) => setEmployees(clampEmployees(Number(e.target.value)))}
              style={{ '--range-progress': `${rangeProgress}%` } as React.CSSProperties}
              className="pricing-range"
            />
          </div>

          <div className="mx-auto mt-5 flex max-w-xl flex-wrap justify-center gap-2">
            {PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={employees === n}
                onClick={() => setEmployees(n)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${employees === n ? 'border-violet-500 bg-violet-600 text-white shadow-sm shadow-violet-600/30' : 'border-slate-200 bg-white text-slate-600 hover:border-violet-300 hover:text-violet-700'}`}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="mx-auto mt-8 flex max-w-xs items-center justify-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
            <button type="button" aria-pressed={billing === 'monthly'} onClick={() => setBilling('monthly')} className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${billing === 'monthly' ? 'bg-violet-600 text-white' : 'text-slate-500 hover:text-slate-800'}`}>Mensuelle</button>
            <button type="button" aria-pressed={billing === 'annual'} onClick={() => setBilling('annual')} className={`flex-1 rounded-full px-4 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${billing === 'annual' ? 'bg-violet-600 text-white' : 'text-slate-500 hover:text-slate-800'}`}>Annuelle</button>
          </div>
          {billing === 'monthly' && <p className="mt-2 text-center text-xs text-slate-600">Passez en annuel : {ANNUAL_MONTHS_OFFERED} mois offerts.</p>}
        </div>

        {/* Result cards, one per plan, updated live from the shared configuration above. */}
        <div aria-live="polite" className="mt-10 grid gap-6 lg:grid-cols-2">
          {PRICING_PLANS.map((plan) => {
            const estimate = estimatePrice(plan.id, employees, billing);
            const signupHref = `/signup?plan=${plan.id}&employees=${employees}&billing=${billing}`;
            return (
              <article key={plan.id} className={`relative flex flex-col rounded-3xl border p-8 ${plan.highlight ? 'border-violet-400 bg-gradient-to-b from-violet-50 to-white shadow-2xl shadow-violet-600/15 ring-2 ring-violet-500/30' : 'border-slate-200 bg-white shadow-sm'}`}>
                {plan.highlight && <span className="absolute -top-3 left-8 rounded-full bg-violet-600 px-3 py-1 text-xs font-semibold text-white">Recommandé</span>}
                <h2 className="text-2xl font-bold text-slate-900">{plan.name}</h2>
                <p className="mt-2 text-sm text-slate-600">{plan.tagline}</p>

                <p className="mt-6 flex items-baseline gap-2">
                  <span key={estimate.displayMonthly} className="lx-pop text-4xl font-bold text-slate-900">{eur0.format(estimate.displayMonthly)}</span>
                  <span className="text-sm text-slate-500">HT / mois</span>
                </p>

                {/* Calculation breakdown — how this number was reached, never left ambiguous. */}
                <div className="mt-2 text-xs leading-5 text-slate-500">
                  {estimate.lines.length > 1 ? (
                    <>
                      <ul>{estimate.lines.map((l) => <li key={l.from}>{l.from} à {l.to} : {l.count} × {eur2.format(l.perEmployee)} = {eur2.format(l.subtotal)}</li>)}</ul>
                      {estimate.minimumApplied && <p>Minimum mensuel de {eur0.format(plan.minimum)} HT appliqué.</p>}
                    </>
                  ) : estimate.minimumApplied
                    ? <>Minimum mensuel de {eur0.format(plan.minimum)} HT appliqué ({employees} collaborateur{employees > 1 ? 's' : ''} × {eur2.format(plan.perEmployee)} = {eur2.format(estimate.rawMonthly)}).</>
                    : <>{employees} collaborateur{employees > 1 ? 's' : ''} × {eur2.format(plan.perEmployee)} HT.</>}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {billing === 'monthly'
                    ? `Facturé ${eur0.format(estimate.chargePerCycle)} HT chaque mois.`
                    : `Facturé ${eur0.format(estimate.chargePerCycle)} HT une fois par an (${BILLED_MONTHS_ANNUAL} mois), pour 12 mois de service.`}
                </p>

                {billing === 'annual' && estimate.annualSavings > 0 && (
                  <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">Vous économisez {eur0.format(estimate.annualSavings)} HT / an</p>
                )}
                {billing === 'monthly' && estimate.annualSavings > 0 && (
                  <p className="mt-3 text-xs text-slate-500">Passez en annuel pour économiser {eur0.format(estimate.annualSavings)} HT / an ({ANNUAL_MONTHS_OFFERED} mois offerts).</p>
                )}

                <dl className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Par collaborateur / mois</dt>
                    <dd className="font-semibold text-slate-900">{eur2.format(estimate.perEmployeePerMonth)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Total sur 12 mois</dt>
                    <dd className="font-semibold text-slate-900">{eur0.format(estimate.annualTotal)}</dd>
                  </div>
                </dl>

                <ul className="mt-6 space-y-3 text-sm text-slate-700">
                  {plan.includes.map((item) => (
                    <li key={item} className="flex gap-3"><IncludeMark item={item} />{item}</li>
                  ))}
                </ul>

                <Link href={signupHref} onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, employees, billing })} className={`mt-8 inline-flex w-full items-center justify-center rounded-full px-6 py-3 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${plan.highlight ? 'bg-violet-600 text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500' : 'border border-slate-300 text-slate-800 hover:border-violet-300 hover:text-violet-700'}`}>{plan.cta.label}</Link>
                <p className="mt-3 text-center text-xs text-slate-500">Essai libre, sans carte bancaire ni engagement imposé.</p>
              </article>
            );
          })}
        </div>

        {employees >= MAX_EMPLOYEES && <p role="status" className="mt-4 text-center text-sm font-medium text-violet-700">Au-delà de {MAX_EMPLOYEES.toLocaleString('fr-FR')} collaborateurs, la tarification se fait sur devis.</p>}

        <article aria-labelledby="entreprise-titre" className="mt-6 flex flex-col gap-6 rounded-3xl border border-slate-200 bg-white p-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <h2 id="entreprise-titre" className="text-2xl font-bold text-slate-900">{ENTERPRISE_PLAN.name} <span className="text-base font-medium text-slate-500">· sur devis</span></h2>
            <p className="mt-2 text-sm text-slate-600">{ENTERPRISE_PLAN.tagline}</p>
            <ul className="mt-4 grid gap-x-8 gap-y-2 text-sm text-slate-700 sm:grid-cols-2">
              {ENTERPRISE_PLAN.includes.map((item) => <li key={item} className="flex gap-3"><IncludeMark item={item} />{item}</li>)}
            </ul>
          </div>
          <Link href="/contact?sujet=devis"  className="inline-flex shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white px-7 py-3.5 font-semibold text-slate-800 hover:border-indigo-300 hover:text-indigo-700">Demander un devis</Link>
        </article>

        {/* Discreet, opt-in entry point to the advisor questionnaire — never shown expanded by
            default, see PricingTools.tsx. */}
        <button type="button" onClick={onAskAdvisor} className="mx-auto mt-6 flex min-h-11 w-fit items-center gap-1.5 text-xs font-semibold text-violet-600 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-400">
          <HelpCircle size={13} aria-hidden />Besoin d’aide pour choisir ? Répondez à 3 questions
        </button>

        <p className="mt-6 text-center text-xs text-slate-500">Prix en euros, hors taxes. Le montant affiché est calculé par la même règle que celle appliquée au paiement ; la TVA applicable est ajoutée sur la page de paiement. L’essai de 14 jours ne déclenche aucun paiement.</p>

        <div className="mt-8 rounded-2xl border border-dashed border-violet-300 bg-violet-50/60 p-6 text-center">
          <p className="text-sm font-semibold text-slate-900">Cabinets et consultants cyber : un compte, tous vos clients</p>
          <p className="mt-2 text-sm text-slate-600">Basculez d’une organisation cliente à l’autre sans ressaisir d’identifiants, chaque espace restant complet et isolé. Pour un effectif important ou un besoin spécifique, contactez l’équipe pour une étude personnalisée.</p>
          <Link href="/partenaire" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet-600 hover:text-violet-700">En savoir plus →</Link>
        </div>
      </div>
    </section>
  );
}
