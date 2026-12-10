import { Check, Minus } from 'lucide-react';
import { FEATURE_CATEGORIES, PRICING_PLANS, type FeatureValue } from '../../../lib/pricing';

/**
 * Every line of every offer, from FEATURE_CATEGORIES (bound to the entitlements and checked by claims.test.ts).
 * Desktop: one semantic table. Phone: one block per line with the three offers named, so nothing scrolls sideways.
 */

function Value({ v }: { v: FeatureValue }) {
  if (v === true) return <><Check size={17} aria-hidden className="text-violet-700" /><span className="sr-only">Inclus</span></>;
  if (v === false) return <><Minus size={17} aria-hidden className="text-slate-300" /><span className="sr-only">Non inclus</span></>;
  return <span className="text-[12.5px] font-semibold leading-4 text-amber-900">{v}</span>;
}

const word = (v: FeatureValue) => (v === true ? 'Inclus' : v === false ? 'Non inclus' : v);

export function PlanTable() {
  return (
    <div>
      <div className="hidden overflow-hidden rounded-[20px] bg-white ring-1 ring-hairline md:block">
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Ce qui est inclus dans Essentiel, Pro et Entreprise</caption>
          <colgroup><col className="w-[46%]" /><col /><col /><col /></colgroup>
          <thead className="border-b border-hairline">
            <tr>
              <th scope="col" className="px-5 py-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-slate-500">Fonction</th>
              {PRICING_PLANS.map((p) => (
                <th key={p.id} scope="col" className={`px-4 py-4 text-center ${p.highlight ? 'bg-violet-50/70' : ''}`}>
                  <span className="block text-[15px] font-semibold">{p.name}</span>
                  <span className="block text-[12px] font-normal text-slate-500">{p.role}</span>
                </th>
              ))}
            </tr>
          </thead>
          {FEATURE_CATEGORIES.map((cat) => (
            <tbody key={cat.id}>
              <tr className="border-b border-hairline bg-paper">
                <th scope="colgroup" colSpan={4} className="px-5 py-2.5 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-ink">{cat.label}</th>
              </tr>
              {cat.rows.map((r) => (
                <tr key={r.label} className="border-b border-hairline last:border-0">
                  <th scope="row" className="px-5 py-3 text-[14px] font-normal leading-5 text-slate-800">
                    {r.label}
                    {r.hint && <span className="mt-0.5 block text-[12.5px] leading-[1.1rem] text-slate-500">{r.hint}</span>}
                  </th>
                  {(['essentiel', 'pro', 'entreprise'] as const).map((id) => (
                    <td key={id} className={`px-4 py-3 text-center align-middle ${id === 'pro' ? 'bg-violet-50/70' : ''}`}><span className="inline-flex justify-center"><Value v={r[id]} /></span></td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      <div className="space-y-6 md:hidden">
        {FEATURE_CATEGORIES.map((cat) => (
          <section key={cat.id} aria-label={cat.label}>
            <h4 className="border-b border-hairline pb-2 text-[12.5px] font-semibold uppercase tracking-[0.08em]">{cat.label}</h4>
            <ul className="divide-y divide-hairline">
              {cat.rows.map((r) => (
                <li key={r.label} className="py-3">
                  <p className="text-[14px] font-medium leading-5">{r.label}</p>
                  <dl className="mt-2 grid grid-cols-3 gap-2 text-[12.5px]">
                    {PRICING_PLANS.map((p) => (
                      <div key={p.id} className={`rounded-lg px-2 py-1.5 ${p.highlight ? 'bg-violet-50' : 'bg-white ring-1 ring-hairline'}`}>
                        <dt className="text-slate-500">{p.name}</dt>
                        <dd className={`mt-0.5 font-semibold leading-4 ${r[p.id] === false ? 'text-slate-400' : 'text-ink'}`}>{word(r[p.id])}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
