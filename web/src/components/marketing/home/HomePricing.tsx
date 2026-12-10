'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check, Minus, Plus } from 'lucide-react';
import { ANNUAL_MONTHS_OFFERED, BILLED_MONTHS_ANNUAL, MAX_EMPLOYEES, PRICING_PLANS, clampEmployees, estimatePrice, type BillingPeriod } from '../../../lib/pricing';
import { trackMarketingEvent } from '../../../lib/marketing-analytics';
import { isNotShippedYet } from '../IncludeMark';
import '../marketing-motion.css';

/**
 * The homepage pricing: one headcount, one billing period, three plans priced by lib/pricing.ts (the engine Stripe's
 * amount comes from). The headline is the monthly cost for THAT headcount (floor included); the line under it says
 * what is actually charged per cycle, so a monthly and a yearly amount are never confused.
 */

const PRESETS = [10, 50, 100, 250, 500, 1_000];
const DEFAULT_EMPLOYEES = 50;

const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = (v: number) => (Number.isInteger(v) ? eur0 : eur2).format(v);
const count = new Intl.NumberFormat('fr-FR');

/** Rolls a figure to its new value (transform-free: only the text changes). Instant when motion is reduced. */
function Amount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    shown.current = value;
    if (from === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = eur(value); return; }
    let raf = 0;
    const start = performance.now();
    const dur = 420;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const v = from + (value - from) * e;
      el.textContent = k < 1 ? eur0.format(Math.round(v)) : eur(value);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span ref={ref}>{eur(value)}</span>;
}

/** Lines that set a plan apart: what it adds to the previous one, without the "Tout ce qui est inclus dans…" line. */
const PLAN_LINES: Record<string, { lead: string; lines: string[] }> = {
  essentiel: { lead: 'Pour bien démarrer', lines: PRICING_PLANS[0].includes.slice(0, 5) },
  pro: {
    lead: 'Tout Essentiel, plus',
    lines: [
      'Programmes automatiques : formation assignée après chaque clic',
      'Relances, échéances et nouvel essai automatiques',
      'Humely Risque humain détaillé et actions prioritaires',
      'Accompagnement individuel et rapport direction',
      'Cyber League sur adhésion volontaire',
    ],
  },
  entreprise: { lead: 'Tout Pro, plus', lines: PRICING_PLANS[2].includes.filter((l) => !l.startsWith('Tout ce qui')) },
};

export function HomePricing() {
  const [employees, setEmployees] = useState(DEFAULT_EMPLOYEES);
  const [billing, setBilling] = useState<BillingPeriod>('monthly');
  const inputId = useId();
  const sliderId = useId();
  const annual = billing === 'annual';
  const sliderMax = 1_000;

  return (
    <div>
      {/* Controls: headcount and billing period. */}
      <div data-up className="grid gap-8 border-y border-hairline py-8 lg:grid-cols-[1.4fr_1fr] lg:items-end lg:gap-16">
        <div>
          <label htmlFor={inputId} className="hm-eyebrow text-slate-500">Nombre de collaborateurs</label>
          <div className="mt-3 flex items-center gap-3">
            <button type="button" aria-label="Retirer un collaborateur" onClick={() => setEmployees((n) => clampEmployees(n - 1))} className="hm-round-btn"><Minus size={16} aria-hidden /></button>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_EMPLOYEES}
              value={employees}
              onChange={(e) => setEmployees(clampEmployees(Number(e.target.value)))}
              className="h-12 w-32 rounded-xl border border-hairline bg-white text-center text-2xl font-semibold tabular-nums text-ink outline-none focus-visible:border-signal focus-visible:ring-2 focus-visible:ring-signal/30 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button type="button" aria-label="Ajouter un collaborateur" onClick={() => setEmployees((n) => clampEmployees(n + 1))} className="hm-round-btn"><Plus size={16} aria-hidden /></button>
          </div>
          <label htmlFor={sliderId} className="sr-only">Curseur du nombre de collaborateurs</label>
          <input
            id={sliderId}
            type="range"
            min={1}
            max={sliderMax}
            value={Math.min(employees, sliderMax)}
            onChange={(e) => setEmployees(clampEmployees(Number(e.target.value)))}
            style={{ '--range-progress': `${(Math.min(employees, sliderMax) / sliderMax) * 100}%` } as React.CSSProperties}
            className="pricing-range mt-6"
          />
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Effectifs courants">
            {PRESETS.map((n) => (
              <button key={n} type="button" aria-pressed={employees === n} onClick={() => setEmployees(n)} className={`min-h-9 rounded-full px-3.5 text-xs font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-signal/50 ${employees === n ? 'bg-ink text-white' : 'bg-white text-slate-600 ring-1 ring-hairline hover:text-ink hover:ring-slate-300'}`}>{count.format(n)}</button>
            ))}
          </div>
        </div>

        <div>
          <p id="hm-billing" className="hm-eyebrow text-slate-500">Facturation</p>
          <div role="group" aria-labelledby="hm-billing" className="relative mt-3 grid w-full max-w-sm grid-cols-2 rounded-full bg-white p-1 ring-1 ring-hairline">
            <span aria-hidden className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-ink transition-transform duration-300 ease-out motion-reduce:transition-none ${annual ? 'translate-x-full' : ''}`} />
            <button type="button" aria-pressed={!annual} onClick={() => setBilling('monthly')} className={`relative z-10 min-h-11 rounded-full text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-signal/50 ${!annual ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>Mensuelle</button>
            <button type="button" aria-pressed={annual} onClick={() => setBilling('annual')} className={`relative z-10 min-h-11 rounded-full text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-signal/50 ${annual ? 'text-white' : 'text-slate-600 hover:text-ink'}`}>Annuelle <span className={annual ? 'text-emerald-300' : 'text-emerald-700'}>· {ANNUAL_MONTHS_OFFERED} mois offerts</span></button>
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-500">{annual ? `Réglé en une fois, ${BILLED_MONTHS_ANNUAL} mois facturés pour 12 mois de service.` : 'Réglé chaque mois, résiliable à la fin de la période payée.'}</p>
        </div>
      </div>

      {/* Plans. Pro is the recommended one: it is the only dark column, nothing else is louder. */}
      <div aria-live="polite" className="mt-10 grid gap-5 lg:grid-cols-3 lg:gap-0">
        {PRICING_PLANS.map((plan, i) => {
          const est = estimatePrice(plan.id, employees, billing);
          const pro = plan.highlight;
          const lines = PLAN_LINES[plan.id];
          const signup = `/signup?plan=${plan.id}&employees=${employees}&billing=${billing}`;
          return (
            <article
              key={plan.id}
              data-plan={plan.id}
              aria-labelledby={`hm-plan-${plan.id}`}
              className={`relative flex flex-col rounded-[22px] p-7 sm:p-8 ${pro ? 'z-10 bg-ink text-white shadow-[0_40px_80px_-40px_rgba(16,14,43,0.8)] lg:-my-5 lg:py-12' : `bg-white ring-1 ring-hairline ${i === 0 ? 'lg:rounded-r-none' : 'lg:rounded-l-none'}`}`}
            >
              <div className="flex items-baseline justify-between gap-4">
                <h3 id={`hm-plan-${plan.id}`} className="text-2xl font-semibold tracking-tight">{plan.name}</h3>
                {pro ? <span className="rounded-full bg-signal px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-white">Recommandé</span> : <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">{plan.role}</span>}
              </div>
              <p className={`mt-3 text-sm leading-6 lg:min-h-[4.5rem] ${pro ? 'text-mist' : 'text-slate-600'}`}>{plan.tagline}</p>

              <div className={`mt-6 border-t pt-6 ${pro ? 'border-white/15' : 'border-hairline'}`}>
                {est.quoteOnly ? (
                  <>
                    <p className="text-4xl font-semibold tracking-tight">Sur devis</p>
                    <p className={`mt-2 text-sm leading-6 ${pro ? 'text-mist' : 'text-slate-600'}`}>Au-delà de {count.format(est.ceiling)} collaborateurs, le tarif se construit avec vous.</p>
                  </>
                ) : (
                  <>
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-5xl font-semibold tabular-nums tracking-[-0.04em]"><Amount value={est.displayMonthly} /></span>
                      <span className={`text-sm ${pro ? 'text-mist' : 'text-slate-500'}`}>HT / mois{annual ? ' en moyenne' : ''}</span>
                    </p>
                    <p className={`mt-2 text-sm leading-6 ${pro ? 'text-white/80' : 'text-slate-600'}`}>
                      {annual ? <>Facturé <strong className="font-semibold tabular-nums">{eur(est.chargePerCycle)} HT</strong> une fois par an</> : <>Facturé <strong className="font-semibold tabular-nums">{eur(est.chargePerCycle)} HT</strong> chaque mois</>}
                    </p>
                    <p className={`mt-1 text-xs leading-5 ${pro ? 'text-mist' : 'text-slate-500'}`}>
                      {eur(plan.perEmployee)} par collaborateur et par mois · minimum {eur(plan.minimum)} HT par mois{est.minimumApplied ? ' (appliqué)' : ''}
                    </p>
                    <p className={`mt-3 min-h-7 text-xs font-semibold ${pro ? 'text-emerald-300' : 'text-emerald-700'}`}>
                      {annual && est.annualSavings > 0 ? `${eur(est.annualSavings)} HT économisés sur l’année` : ' '}
                    </p>
                  </>
                )}
              </div>

              {est.quoteOnly ? (
                <Link href="/contact?sujet=devis" onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, employees, billing })} className={`hm-btn mt-5 w-full ${pro ? 'hm-btn-light' : 'hm-btn-outline'}`}>Demander un devis</Link>
              ) : (
                <Link href={signup} onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, employees, billing })} className={`hm-btn mt-5 w-full ${pro ? 'hm-btn-primary' : 'hm-btn-outline'}`}>
                  {plan.cta.label} <ArrowRight size={16} aria-hidden />
                </Link>
              )}

              <p className={`mt-8 font-mono text-[11px] uppercase tracking-[0.14em] ${pro ? 'text-[#c4b5fd]' : 'text-signal'}`}>{lines.lead}</p>
              <ul className={`mt-4 space-y-3 text-sm leading-6 ${pro ? 'text-white/85' : 'text-slate-700'}`}>
                {lines.lines.map((l) => (
                  <li key={l} className="flex gap-3">
                    {isNotShippedYet(l)
                      ? <span className={`mt-1 shrink-0 font-mono text-[10px] uppercase tracking-wider ${pro ? 'text-mist' : 'text-slate-400'}`} aria-label="Pas encore disponible">Bientôt</span>
                      : <Check size={16} aria-hidden className={`mt-1 shrink-0 ${pro ? 'text-[#c4b5fd]' : 'text-signal'}`} />}
                    <span>{isNotShippedYet(l) ? l.replace(/\s*:\s*bientôt$/i, '') : l}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      <div data-up className="mt-12 flex flex-col gap-3 text-sm leading-6 text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <p>Prix hors taxes, TVA ajoutée au paiement. L’essai donne accès à tout le produit, quelle que soit l’offre choisie.</p>
        <p className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href="/tarification#comparatif" className="hm-link">Comparer les offres en détail</Link>
          <Link href="/contact?sujet=devis" className="hm-link">Plus de 2 000 collaborateurs : demander un devis</Link>
        </p>
      </div>
    </div>
  );
}
