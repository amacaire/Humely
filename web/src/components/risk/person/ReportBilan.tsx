"use client";

import { AlertCircle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import type { EmployeeProfile } from '../../../lib/risk';
import { attentionSigns, encouragingSigns, groupBehaviors, groupFacts } from '../../../lib/risk-report';
import { PANEL } from '../risk-ui';
import { BehaviorRow } from './BehaviorRow';

/**
 * C — the behavioural report, the heart of the page. Two columns that answer two questions: what already works (solid behaviours, and the encouraging signs the evaluation
 * really holds), what to strengthen (the behaviours that are not solid, weakest first, the one to start with set apart). A behaviour is read through its OWN definition: a
 * high value is only « good » where the behaviour says so. What has not been observed is neither — it is said as such, at the bottom.
 */
export function ReportBilan({ data }: { data: EmployeeProfile }) {
  const groups = groupBehaviors(data.behaviors, data.workOn?.key);
  const signs = encouragingSigns(data);
  const attention = attentionSigns(data);
  const facts = groupFacts(data.observations);

  return (
    <div>
      <div className="space-y-5">
        <section aria-labelledby="bilan-works" className={`${PANEL} border-t-[3px] border-t-emerald-400 p-5 sm:p-6 dark:border-t-emerald-500`}>
          <h4 id="bilan-works" className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><CheckCircle2 size={16} aria-hidden className="text-emerald-600 dark:text-emerald-400" />Ce qui fonctionne</h4>
          {groups.works.length === 0 && signs.length === 0 ? (
            <p className="mt-3 text-[13px] leading-6 text-slate-700 dark:text-slate-300">Aucun comportement n’est encore solide et aucun signe encourageant n’a été mesuré. Cela ne dit rien de la personne : cela vient de ce qui a pu être observé jusqu’ici.</p>
          ) : (
            <div className="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
              {groups.works.map((b) => <ul key={b.key}><BehaviorRow behavior={b} facts={facts[b.key]} /></ul>)}
              {signs.map((s) => (
                <div key={s.key} className="flex gap-3">
                  <Sparkles size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <p className="text-[13px] leading-5"><span className="font-semibold text-slate-950 dark:text-slate-100">{s.label}</span>{s.detail && <span className="mt-0.5 block text-slate-700 dark:text-slate-300">{s.detail}</span>}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="bilan-strengthen" className={`${PANEL} border-t-[3px] border-t-orange-400 p-5 sm:p-6 dark:border-t-orange-500`}>
          <h4 id="bilan-strengthen" className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><AlertCircle size={16} aria-hidden className="text-orange-600 dark:text-orange-400" />Ce qui peut être renforcé</h4>
          {groups.toStrengthen.length === 0 ? (
            <p className="mt-3 text-[13px] leading-6 text-slate-700 dark:text-slate-300">Aucun comportement à renforcer : ce qui est mesuré est solide.</p>
          ) : (
            <div className="mt-4 grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
              {groups.first && <ul><BehaviorRow behavior={groups.first} facts={facts[groups.first.key]} featured /></ul>}
              <ul className="space-y-5 lg:border-l lg:border-slate-100 lg:pl-8 dark:lg:border-slate-800">{groups.toStrengthen.filter((b) => b.key !== groups.first?.key).map((b) => <BehaviorRow key={b.key} behavior={b} facts={facts[b.key]} />)}</ul>
            </div>
          )}
          {attention.length > 0 && <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">{attention.map((s) => <li key={s.key} className="text-[13px] leading-5"><span className="font-semibold text-slate-950 dark:text-slate-100">{s.label}</span>{s.detail && <span className="block text-slate-700 dark:text-slate-300">{s.detail}</span>}</li>)}</ul>}
        </section>
      </div>

      {groups.notMeasured.length > 0 && (
        <p className="mt-4 text-xs leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold">Pas encore mesuré : </span>{groups.notMeasured.map((b) => b.label).join(', ')}. Ce n’est ni un bon ni un mauvais résultat : rien n’a pu être observé sur ce point.</p>
      )}
      {facts.other.length > 0 && <ul className="mt-3 space-y-1">{facts.other.map((f) => <li key={f} className="text-xs leading-5 text-slate-700 dark:text-slate-300">{f}</li>)}</ul>}
      <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-600 dark:text-slate-400"><Info size={13} aria-hidden className="mt-0.5 shrink-0" /><span>Chaque comportement a sa propre échelle de 0 à 100 (plus haut = mieux) : ces valeurs ne se comparent pas à l’indice de risque, qui va dans l’autre sens. <strong className="font-semibold text-slate-800 dark:text-slate-200">Des faits relevés en simulation : un exercice d’entraînement, pas une preuve d’intention.</strong></span></p>
    </div>
  );
}
