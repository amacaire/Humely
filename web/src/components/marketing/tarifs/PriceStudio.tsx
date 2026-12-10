'use client';

import Link from 'next/link';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowRight, Check, Clock, Minus, Plus } from 'lucide-react';
import { ANNUAL_MONTHS_OFFERED, BILLED_MONTHS_ANNUAL, PRICING_PLANS, estimatePrice, type BillingPeriod, type PriceEstimate } from '../../../lib/pricing';
import { trackMarketingEvent } from '../../../lib/marketing-analytics';
import { ENTERPRISE_CEILING, OFFERS, SELF_SERVE_MAX } from './content';

/**
 * The three offers and the calculator, as one instrument: one headcount and one billing period re-price the three
 * columns, and the ledger under them shows the arithmetic line by line. Every amount comes from estimatePrice (the
 * engine Stripe charges from): monthly = max(minimum, rate × headcount); annual = monthly × 10 for 12 months.
 * Monthly, annual, per-collaborator and minimum figures are always labelled as such and never share a number.
 */

const DEFAULT = '100';
const PRESETS = [10, 50, 100, 250, 500, 1_000, 2_000];
const SLIDER_TOP = 2_500;
const num = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const fmt = (n: number) => num.format(Math.round(n));
const euro = (n: number) => `${fmt(n)} €`;

type Parsed =
  | { kind: 'ok'; n: number }
  | { kind: 'empty' | 'decimal' | 'negative' | 'zero' | 'invalid' }
  | { kind: 'huge'; n: number };

/** What the visitor typed, read strictly: spaces as thousands separators are fine, anything else is explained. */
export function parseHeadcount(raw: string): Parsed {
  const v = raw.replace(/[\s  ]/g, '');
  if (v === '') return { kind: 'empty' };
  if (/^-/.test(v)) return { kind: 'negative' };
  if (/^\d+[.,]\d*$/.test(v)) return /^\d+[.,]0*$/.test(v) ? parseHeadcount(v.split(/[.,]/)[0]) : { kind: 'decimal' };
  if (!/^\d+$/.test(v)) return { kind: 'invalid' };
  const n = Number(v);
  if (n === 0) return { kind: 'zero' };
  if (n > SELF_SERVE_MAX) return { kind: 'huge', n };
  return { kind: 'ok', n };
}

const MESSAGES: Record<Exclude<Parsed['kind'], 'ok'>, string> = {
  empty: 'Indiquez un nombre de collaborateurs pour voir les montants.',
  decimal: 'Un nombre entier de collaborateurs, sans virgule.',
  negative: 'Le nombre de collaborateurs ne peut pas être négatif.',
  zero: 'Il faut au moins 1 collaborateur.',
  invalid: 'Seuls les chiffres sont acceptés.',
  huge: `Au-delà de ${fmt(SELF_SERVE_MAX)} collaborateurs, les trois offres sont établies sur devis.`,
};

/** The big figure: tweens from the previous amount (GSAP), set at once when motion is reduced. */
function Amount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  useLayoutEffect(() => {
    const el = ref.current;
    const from = prev.current;
    prev.current = value;
    if (!el || from === value) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(value); return; }
    const o = { v: from };
    el.textContent = fmt(from);
    const tween = gsap.to(o, { v: value, duration: 0.55, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = fmt(value); } });
    const nudge = gsap.fromTo(el, { y: value > from ? 5 : -5 }, { y: 0, duration: 0.4, ease: 'power2.out' });
    return () => { tween.kill(); nudge.kill(); el.textContent = fmt(value); };
  }, [value]);
  return <span ref={ref} className="inline-block tabular-nums" dangerouslySetInnerHTML={{ __html: fmt(value) }} />;
}

const sliderPos = (n: number) => Math.round((Math.log(Math.min(Math.max(n, 1), SLIDER_TOP)) / Math.log(SLIDER_TOP)) * 1000);
const sliderValue = (pos: number) => Math.max(1, Math.round(Math.exp((pos / 1000) * Math.log(SLIDER_TOP))));
const nice = (n: number) => (n < 30 ? n : n < 200 ? Math.round(n / 5) * 5 : n < 1_000 ? Math.round(n / 10) * 10 : Math.round(n / 50) * 50);

export function PriceStudio() {
  const [raw, setRaw] = useState(DEFAULT);
  const [billing, setBilling] = useState<BillingPeriod>('monthly');
  const ids = { input: useId(), msg: useId(), slider: useId(), billing: useId() };
  const parsed = parseHeadcount(raw);
  const n = parsed.kind === 'ok' || parsed.kind === 'huge' ? parsed.n : null;
  const priced = parsed.kind === 'ok';
  const estimates = priced ? PRICING_PLANS.map((p) => estimatePrice(p.id, parsed.n, billing)) : null;
  const annual = billing === 'annual';

  const step = (d: number) => setRaw(String(Math.min(SELF_SERVE_MAX + 1, Math.max(1, (n ?? Number(DEFAULT)) + d))));
  const status = priced
    ? `Montants pour ${fmt(parsed.n)} collaborateur${parsed.n > 1 ? 's' : ''}, en facturation ${annual ? 'annuelle' : 'mensuelle'}, hors taxes.`
    : MESSAGES[parsed.kind];

  return (
    <div>
      {/* ---------- The instrument: headcount and billing ---------- */}
      <div data-calc className="grid gap-8 rounded-[24px] bg-white p-5 ring-1 ring-hairline sm:p-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-12 lg:p-10">
        <div>
          <label htmlFor={ids.input} className="hm-eyebrow text-slate-500">Nombre de collaborateurs</label>
          <div className="mt-4 flex items-center gap-3">
            <button type="button" onClick={() => step(-1)} aria-label="Retirer un collaborateur" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-1 ring-hairline outline-none transition-colors hover:bg-violet-50 hover:ring-violet-300 focus-visible:ring-2 focus-visible:ring-violet-600"><Minus size={18} aria-hidden /></button>
            <input
              id={ids.input}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={7}
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              onBlur={() => { const p = parseHeadcount(raw); if (p.kind === 'ok' || p.kind === 'huge') setRaw(String(p.n)); }}
              aria-describedby={ids.msg}
              aria-invalid={!priced && parsed.kind !== 'huge' && parsed.kind !== 'empty'}
              className="h-16 w-full min-w-0 rounded-2xl border border-hairline bg-paper px-4 text-center text-[2.1rem] font-semibold tabular-nums tracking-[-0.03em] text-ink outline-none transition-colors focus:border-violet-500 focus:bg-white focus-visible:ring-4 focus-visible:ring-violet-200 aria-[invalid=true]:border-rose-400 sm:text-[2.4rem]"
            />
            <button type="button" onClick={() => step(1)} aria-label="Ajouter un collaborateur" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-1 ring-hairline outline-none transition-colors hover:bg-violet-50 hover:ring-violet-300 focus-visible:ring-2 focus-visible:ring-violet-600"><Plus size={18} aria-hidden /></button>
          </div>
          <label htmlFor={ids.slider} className="sr-only">Curseur du nombre de collaborateurs, de 1 à {fmt(SLIDER_TOP)}</label>
          <input
            id={ids.slider}
            type="range"
            min={0}
            max={1000}
            value={sliderPos(n ?? 1)}
            aria-valuetext={n ? `${fmt(n)} collaborateurs` : 'Aucun effectif'}
            onChange={(e) => setRaw(String(nice(sliderValue(Number(e.target.value)))))}
            style={{ '--range-progress': `${sliderPos(n ?? 1) / 10}%` } as React.CSSProperties}
            className="tf-range mt-6"
          />
          <div role="group" aria-label="Effectifs courants" className="mt-4 flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p} type="button" aria-pressed={n === p} onClick={() => setRaw(String(p))} className={`min-h-9 rounded-full px-3 font-mono text-[12.5px] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-600 ${n === p ? 'bg-ink text-white' : 'text-slate-600 ring-1 ring-hairline hover:text-ink hover:ring-violet-300'}`}>{fmt(p)}</button>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between gap-6">
          <div>
            <p id={ids.billing} className="hm-eyebrow text-slate-500">Facturation</p>
            <div role="radiogroup" aria-labelledby={ids.billing} className="tf-toggle relative mt-4 grid grid-cols-2 rounded-full bg-paper p-1 ring-1 ring-hairline" data-annual={annual}>
              <span aria-hidden className="tf-toggle-thumb absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-ink" />
              {(['monthly', 'annual'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={billing === b}
                  onClick={() => setBilling(b)}
                  onKeyDown={(e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); const next = billing === 'monthly' ? 'annual' : 'monthly'; setBilling(next); (e.currentTarget.parentElement?.querySelector(`[data-b="${next}"]`) as HTMLElement | null)?.focus(); } }}
                  tabIndex={billing === b ? 0 : -1}
                  data-b={b}
                  className={`relative z-10 min-h-11 rounded-full px-3 text-[14px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 ${billing === b ? 'text-white' : 'text-slate-600 hover:text-ink'}`}
                >
                  {b === 'monthly' ? 'Mensuelle' : 'Annuelle'}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[14px] leading-6 text-slate-600">
              {annual
                ? <>Payée une fois par an : <span className="font-semibold text-emerald-800">{BILLED_MONTHS_ANNUAL} mois facturés pour 12</span>, soit {ANNUAL_MONTHS_OFFERED} mois offerts.</>
                : <>Payée chaque mois, sans durée d’engagement. <button type="button" onClick={() => setBilling('annual')} className="hm-link font-medium">{ANNUAL_MONTHS_OFFERED} mois offerts à l’année</button></>}
            </p>
          </div>
          <p id={ids.msg} aria-live="polite" className={`flex items-start gap-2 rounded-xl px-4 py-3 text-[14px] leading-5 ${priced ? 'bg-paper text-slate-600' : parsed.kind === 'empty' || parsed.kind === 'huge' ? 'bg-violet-50 text-violet-900' : 'bg-rose-50 text-rose-900'}`}>
            <span aria-hidden className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${priced ? 'bg-violet-600' : parsed.kind === 'empty' || parsed.kind === 'huge' ? 'bg-violet-600' : 'bg-rose-600'}`} />
            {status}
          </p>
          {/* Phone and tablet: the three results right under the controls, so changing the headcount shows its effect at once. */}
          <dl aria-label="Résumé des trois offres" className="grid grid-cols-3 gap-px overflow-hidden rounded-xl bg-hairline ring-1 ring-hairline lg:hidden">
            {PRICING_PLANS.map((p, i) => {
              const e = estimates?.[i];
              const quote = parsed.kind === 'huge' || e?.quoteOnly;
              return (
                <div key={p.id} className={`px-2.5 py-2.5 ${p.highlight ? 'bg-violet-50' : 'bg-white'}`}>
                  <dt className="text-[12px] text-slate-500">{p.name}</dt>
                  <dd className="mt-0.5 text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-ink">{quote ? 'Sur devis' : e ? euro(annual ? e.annualTotal : e.baseMonthly) : '—'}</dd>
                  {e && !quote && <dd className="text-[11.5px] text-slate-500">HT {annual ? 'par an' : 'par mois'}</dd>}
                </div>
              );
            })}
          </dl>
        </div>
      </div>

      {/* ---------- The three offers ---------- */}
      <div className="mt-8 grid gap-5 lg:mt-12 lg:grid-cols-3 lg:items-stretch lg:gap-0">
        {OFFERS.map((offer, i) => (
          <OfferColumn key={offer.id} offer={offer} index={i} estimate={estimates?.[i] ?? null} parsed={parsed} billing={billing} />
        ))}
      </div>

      {n !== null && n > ENTERPRISE_CEILING && (
        <div key="quote" className="hm-matrix-in mt-6 flex flex-col gap-4 rounded-[20px] bg-ink p-6 text-white sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <p className="max-w-[60ch] leading-7 text-white/85">
            <span className="font-semibold text-white">Plus de {fmt(ENTERPRISE_CEILING)} collaborateurs.</span>{' '}
            {parsed.kind === 'huge' ? MESSAGES.huge : `L’offre Entreprise passe sur devis ; Essentiel et Pro gardent leur prix affiché jusqu’à ${fmt(SELF_SERVE_MAX)} collaborateurs.`}
          </p>
          <Link href="/contact?sujet=devis" onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: 'devis', employees: n })} className="hm-btn hm-btn-primary shrink-0">Demander un devis <ArrowRight size={16} aria-hidden /></Link>
        </div>
      )}

      <Ledger estimates={estimates} billing={billing} n={priced ? parsed.n : null} />
    </div>
  );
}

function OfferColumn({ offer, index, estimate, parsed, billing }: { offer: (typeof OFFERS)[number]; index: number; estimate: PriceEstimate | null; parsed: Parsed; billing: BillingPeriod }) {
  const plan = PRICING_PLANS.find((p) => p.id === offer.id)!;
  const recommended = plan.highlight;
  const quote = parsed.kind === 'huge' || (estimate?.quoteOnly ?? false);
  const annual = billing === 'annual';
  const headcount = parsed.kind === 'ok' ? parsed.n : null;
  const signupHref = headcount && !quote ? `/signup?plan=${plan.id}&employees=${headcount}&billing=${billing}` : `/signup?plan=${plan.id}&billing=${billing}`;
  const titleId = `offre-${plan.id}`;

  const shell = recommended
    ? 'z-10 bg-white ring-2 ring-violet-600 lg:-my-5 lg:py-[3.25rem] lg:rounded-[26px] lg:shadow-[0_40px_80px_-48px_rgba(76,29,149,0.55)]'
    : index === 0
      ? 'bg-white/70 ring-1 ring-hairline lg:rounded-l-[22px] lg:rounded-r-none lg:ring-0 lg:border lg:border-r-0 lg:border-hairline'
      : 'bg-white/70 ring-1 ring-hairline lg:rounded-r-[22px] lg:rounded-l-none lg:ring-0 lg:border lg:border-l-0 lg:border-hairline';

  return (
    <article data-offer aria-labelledby={titleId} className={`relative flex flex-col rounded-[22px] p-6 sm:p-8 ${shell}`}>
      {recommended && (
        <p className="absolute -top-3 left-6 rounded-full bg-violet-600 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-white sm:left-8">Offre recommandée</p>
      )}
      <p className="hm-eyebrow text-slate-500"><span className="text-violet-700">0{index + 1}</span> · {plan.role}</p>
      <h3 id={titleId} className="mt-3 text-[2rem] font-semibold leading-none tracking-[-0.04em]">{plan.name}</h3>
      <p className="mt-3 text-[15px] leading-6 text-slate-600 lg:min-h-[4.5rem]">{offer.positioning}</p>

      {/* Price: one figure, labelled with its unit and its period. */}
      <div className="mt-6 min-h-[8.5rem] border-t border-hairline pt-5" aria-live="off">
        {quote ? (
          <>
            <p className="text-[2.6rem] font-semibold leading-none tracking-[-0.045em]">Sur devis</p>
            <p className="mt-3 text-[14px] leading-5 text-slate-600">{parsed.kind === 'huge' ? `Au-delà de ${fmt(SELF_SERVE_MAX)} collaborateurs.` : `Prix affiché jusqu’à ${fmt(plan.maxSelfServe)} collaborateurs.`}</p>
          </>
        ) : estimate ? (
          <>
            <p className="flex items-baseline gap-2">
              <span className="text-[2.9rem] font-semibold leading-none tracking-[-0.05em] sm:text-[3.3rem]"><Amount value={annual ? estimate.annualTotal : estimate.baseMonthly} /> €</span>
              <span className="text-[14px] font-medium text-slate-500">HT {annual ? 'par an' : 'par mois'}</span>
            </p>
            {annual ? (
              <div key="a" className="hm-matrix-in mt-3 space-y-1 text-[14px] leading-5">
                <p className="text-slate-600">{BILLED_MONTHS_ANNUAL} × {euro(estimate.baseMonthly)} HT par mois, pour 12 mois.</p>
                <p className="font-semibold text-emerald-800">{euro(estimate.annualSavings)} HT économisés sur l’année</p>
              </div>
            ) : (
              <div key="m" className="hm-matrix-in mt-3 space-y-1 text-[14px] leading-5 text-slate-600">
                {estimate.minimumApplied ? (
                  <p><span className="mr-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[12px] font-semibold text-amber-900">Minimum appliqué</span>{fmt(estimate.employees)} × {euro(plan.perEmployee)} = {euro(estimate.rawMonthly)}, en dessous du minimum mensuel.</p>
                ) : (
                  <p>{fmt(estimate.employees)} collaborateurs × {euro(plan.perEmployee)} HT par mois.</p>
                )}
                <p>À l’année : {euro(estimate.baseMonthly * BILLED_MONTHS_ANNUAL)} HT, {ANNUAL_MONTHS_OFFERED} mois offerts.</p>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="text-[2.6rem] font-semibold leading-none tracking-[-0.045em] text-slate-300" aria-hidden>—</p>
            <p className="mt-3 text-[14px] leading-5 text-slate-600">Le montant s’affiche dès que l’effectif est valide.</p>
          </>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-hairline text-[13px] ring-1 ring-hairline">
        <div className="bg-paper px-3 py-2.5">
          <dt className="text-slate-500">Par collaborateur</dt>
          <dd className="mt-0.5 font-semibold text-ink">{euro(plan.perEmployee)} HT / mois</dd>
        </div>
        <div className="bg-paper px-3 py-2.5">
          <dt className="text-slate-500">Minimum mensuel</dt>
          <dd className="mt-0.5 font-semibold text-ink">{euro(plan.minimum)} HT</dd>
        </div>
      </dl>

      {quote ? (
        <Link href="/contact?sujet=devis" onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, billing })} className="hm-btn hm-btn-outline mt-6 w-full">Demander un devis</Link>
      ) : (
        <Link
          href={signupHref}
          onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan: plan.id, employees: headcount ?? 0, billing })}
          className={`hm-btn mt-6 w-full ${recommended ? 'hm-btn-primary' : 'hm-btn-outline'}`}
        >
          {plan.cta.label} <ArrowRight size={16} aria-hidden />
        </Link>
      )}

      <div className="mt-7 border-t border-hairline pt-6">
        {offer.inherits && <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-slate-500">{offer.inherits}</p>}
        <ul className={`${offer.inherits ? 'mt-3' : ''} space-y-2.5`}>
          {offer.lead.map((f) => (
            <li key={f} data-feature className="flex gap-2.5 text-[15px] font-semibold leading-6 text-ink"><Check size={17} aria-hidden className="mt-[3px] shrink-0 text-violet-700" />{f}</li>
          ))}
          {offer.rest.map((f) => (
            <li key={f} data-feature className="flex gap-2.5 text-[15px] leading-6 text-slate-700"><Check size={17} aria-hidden className="mt-[3px] shrink-0 text-slate-400" />{f}</li>
          ))}
        </ul>
        {offer.note && <p className="mt-5 flex gap-2 text-[13px] leading-5 text-slate-500"><Clock size={14} aria-hidden className="mt-0.5 shrink-0" />{offer.note}</p>}
      </div>
    </article>
  );
}

/** The arithmetic, in the open: one row per offer, every column named by what it is. */
function Ledger({ estimates, billing, n }: { estimates: PriceEstimate[] | null; billing: BillingPeriod; n: number | null }) {
  return (
    <figure data-up className="mt-14">
      <figcaption className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <span className="text-[1.15rem] font-semibold tracking-[-0.02em]">Le calcul, ligne par ligne</span>
        <span className="font-mono text-[12px] text-slate-500">Mensuel = max(minimum, prix × effectif) · Annuel = mensuel × {BILLED_MONTHS_ANNUAL}</span>
      </figcaption>
      {/* Desktop: a real table. */}
      <div className="mt-4 hidden overflow-hidden rounded-[18px] ring-1 ring-hairline md:block">
        <table className="w-full border-collapse bg-white text-left text-[14px]">
          <caption className="sr-only">Calcul des trois offres{n ? ` pour ${fmt(n)} collaborateurs` : ''}, montants hors taxes</caption>
          <thead className="bg-paper text-[12px] uppercase tracking-[0.06em] text-slate-500">
            <tr>
              <th scope="col" className="px-5 py-3 font-semibold">Offre</th>
              <th scope="col" className="px-4 py-3 font-semibold">Prix × effectif</th>
              <th scope="col" className="px-4 py-3 font-semibold">Minimum mensuel</th>
              <th scope="col" className={`px-4 py-3 font-semibold ${billing === 'monthly' ? 'text-violet-800' : ''}`}>Montant mensuel</th>
              <th scope="col" className={`px-4 py-3 font-semibold ${billing === 'annual' ? 'text-violet-800' : ''}`}>Montant annuel</th>
              <th scope="col" className="px-5 py-3 font-semibold">Économie à l’année</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline tabular-nums">
            {PRICING_PLANS.map((plan, i) => {
              const e = estimates?.[i];
              const quote = !e || e.quoteOnly;
              return (
                <tr key={plan.id}>
                  <th scope="row" className="px-5 py-3.5 font-semibold text-ink">{plan.name}</th>
                  <td className="px-4 py-3.5 text-slate-600">{e && !e.quoteOnly ? `${fmt(e.employees)} × ${euro(plan.perEmployee)} = ${euro(e.rawMonthly)}` : e ? `Au-delà de ${fmt(e.ceiling)} collaborateurs` : `${euro(plan.perEmployee)} par collaborateur`}</td>
                  <td className="px-4 py-3.5 text-slate-600">{euro(plan.minimum)}{e?.minimumApplied && <span className="ml-2 rounded-md bg-amber-100 px-1.5 py-0.5 text-[12px] font-semibold text-amber-900">appliqué</span>}</td>
                  <td className={`px-4 py-3.5 ${billing === 'monthly' ? 'font-semibold text-ink' : 'text-slate-600'}`}>{quote ? (e ? 'Sur devis' : '—') : `${euro(e.baseMonthly)} HT`}</td>
                  <td className={`px-4 py-3.5 ${billing === 'annual' ? 'font-semibold text-ink' : 'text-slate-600'}`}>{quote ? (e ? 'Sur devis' : '—') : `${euro(e.baseMonthly * BILLED_MONTHS_ANNUAL)} HT`}</td>
                  <td className="px-5 py-3.5 text-emerald-800">{quote ? '—' : `${euro(e.baseMonthly * ANNUAL_MONTHS_OFFERED)} HT`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* Phone: one short block per offer, same labels. */}
      <ul className="mt-4 space-y-3 md:hidden">
        {PRICING_PLANS.map((plan, i) => {
          const e = estimates?.[i];
          const quote = !e || e.quoteOnly;
          return (
            <li key={plan.id} className="rounded-2xl bg-white p-4 ring-1 ring-hairline">
              <p className="font-semibold">{plan.name}</p>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13.5px] tabular-nums">
                <div className="col-span-2"><dt className="text-slate-500">Prix × effectif</dt><dd>{e && !e.quoteOnly ? `${fmt(e.employees)} × ${euro(plan.perEmployee)} = ${euro(e.rawMonthly)}` : e ? `Au-delà de ${fmt(e.ceiling)} collaborateurs` : `${euro(plan.perEmployee)} par collaborateur`}</dd></div>
                <div><dt className="text-slate-500">Minimum mensuel</dt><dd>{euro(plan.minimum)}{e?.minimumApplied ? ' (appliqué)' : ''}</dd></div>
                <div><dt className="text-slate-500">Montant mensuel</dt><dd className="font-semibold">{quote ? (e ? 'Sur devis' : '—') : `${euro(e.baseMonthly)} HT`}</dd></div>
                <div><dt className="text-slate-500">Montant annuel</dt><dd className="font-semibold">{quote ? (e ? 'Sur devis' : '—') : `${euro(e.baseMonthly * BILLED_MONTHS_ANNUAL)} HT`}</dd></div>
                <div><dt className="text-slate-500">Économie à l’année</dt><dd className="text-emerald-800">{quote ? '—' : `${euro(e.baseMonthly * ANNUAL_MONTHS_OFFERED)} HT`}</dd></div>
              </dl>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[13px] leading-5 text-slate-500">Montants hors taxes, calculés par le moteur utilisé au paiement. Aucune autre remise ne s’applique.</p>
    </figure>
  );
}

