"use client";

import Link from 'next/link';
import { ArrowRight, Check, Info, MessageCircle } from 'lucide-react';
import { BEHAVIOR_LABEL, type EmployeeProfile } from '../../../lib/risk';
import { BEHAVIOR_TEACHING } from '../../../lib/risk-people';
import { encouragingSigns, groupBehaviors, groupRecommendations } from '../../../lib/risk-report';
import { FOCUS, PANEL } from '../risk-ui';

const PRIMARY = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500';
const SECONDARY = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
const H = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400';

/**
 * E — from the finding to the action. The three actions that exist (every one opens the screen where the person in charge confirms: nothing is sent from here), then, behaviour by
 * behaviour in the order of need, what to do about it: the model's own recommendations on it (with their expected effect, never guaranteed) and ideas for the conversation.
 * The page ends the plan with a three-step way to prepare the exchange, built from what this evaluation holds.
 */
export function ReportPlan({ data, onAssign }: { data: EmployeeProfile; onAssign: () => void }) {
  const groups = groupBehaviors(data.behaviors, data.workOn?.key);
  const plan = groupRecommendations(data.recommendations);
  const signs = encouragingSigns(data);
  const assign = data.suggestedActions.find((a) => a.code === 'ASSIGN_TRAINING');
  const links = data.suggestedActions.filter((a) => a.code !== 'ASSIGN_TRAINING' && a.href);
  const first = groups.first;

  return (
    <div className="space-y-5">
      <div className={`${PANEL} p-5 sm:p-6`}>
        {(assign || links.length > 0) ? (
          <div className="flex flex-wrap gap-2">
            {assign && <button type="button" onClick={onAssign} className={`${PRIMARY} ${FOCUS}`}>{assign.label}<ArrowRight size={13} aria-hidden /></button>}
            {links.map((a) => <Link key={a.code} href={a.href as string} className={`${assign ? SECONDARY : PRIMARY} ${FOCUS}`}>{a.label}</Link>)}
          </div>
        ) : <p className="text-[13px] text-slate-700 dark:text-slate-300">Aucune action n’est proposée pour le moment.</p>}
        <p className="mt-3 flex items-start gap-2 text-[11px] leading-4 text-slate-600 dark:text-slate-400"><Info size={12} aria-hidden className="mt-0.5 shrink-0" />Rien n’est envoyé d’ici : chaque action ouvre l’écran correspondant, où vous confirmez. Ces pistes s’appuient sur des comportements observés en simulation ; elles ne justifient pas à elles seules une décision à l’égard de la personne.</p>
      </div>

      {/* grid-cols-1 = minmax(0, 1fr): without it the implicit column takes the min-content width of the truncated summaries below, 20 px wider than a phone. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {groups.toStrengthen.length === 0 && plan.consolidate.length === 0 && <p className={`${PANEL} px-6 py-8 text-center text-sm text-slate-700 dark:text-slate-300`}>Rien à renforcer pour le moment : les pistes apparaîtront si un comportement en demande.</p>}
          {groups.toStrengthen.map((b, i) => {
            const recs = plan.byBehavior[b.key] ?? [];
            return (
              <details key={b.key} open={i === 0} className={`${PANEL} group`}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:px-6 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0"><span className="block text-sm font-bold text-slate-950 dark:text-slate-100">{b.label}</span><span className="block truncate text-xs text-slate-600 dark:text-slate-400">{b.finding}</span></span>
                  <span className="shrink-0 text-xs font-semibold text-violet-700 group-open:hidden dark:text-violet-300">Voir</span><span className="hidden shrink-0 text-xs font-semibold text-violet-700 group-open:inline dark:text-violet-300">Replier</span>
                </summary>
                <div className="space-y-4 border-t border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
                  {recs.map((r) => (
                    <div key={r.ruleCode}>
                      <p className={H}>Recommandation du modèle</p>
                      <Link href={r.action.href} className={`mt-1 inline-flex items-center gap-1.5 rounded text-[14px] font-semibold text-slate-950 hover:text-violet-700 dark:text-slate-100 dark:hover:text-violet-300 ${FOCUS}`}>{r.title}<ArrowRight size={12} aria-hidden /></Link>
                      <p className="mt-0.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{r.reason}</p>
                      {r.expectedOutcome && <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400"><span className="font-semibold text-slate-800 dark:text-slate-200">Effet attendu, non garanti : </span>{r.expectedOutcome}</p>}
                    </div>
                  ))}
                  <div>
                    <p className={H}>Idées pour accompagner</p>
                    <ul className="mt-2 space-y-1.5">{BEHAVIOR_TEACHING[b.key].ideas.map((idea) => <li key={idea} className="flex gap-2 text-[13px] leading-6 text-slate-700 dark:text-slate-300"><span aria-hidden className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />{idea}</li>)}</ul>
                  </div>
                </div>
              </details>
            );
          })}
          {(plan.consolidate.length > 0 || plan.other.length > 0) && (
            <div className={`${PANEL} space-y-3 p-5 sm:p-6`}>
              {plan.consolidate.map((r) => (
                <div key={r.ruleCode} className="flex gap-3">
                  <Check size={15} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div><p className={H}>À consolider</p><Link href={r.action.href} className={`mt-0.5 inline-block rounded text-[14px] font-semibold text-slate-950 hover:text-violet-700 dark:text-slate-100 dark:hover:text-violet-300 ${FOCUS}`}>{r.title}</Link><p className="text-[13px] leading-5 text-slate-700 dark:text-slate-300">{r.reason}</p>{r.expectedOutcome && <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400"><span className="font-semibold text-slate-800 dark:text-slate-200">Effet attendu, non garanti : </span>{r.expectedOutcome}</p>}</div>
                </div>
              ))}
              {plan.other.map((r) => <div key={r.ruleCode}><Link href={r.action.href} className={`rounded text-[14px] font-semibold text-slate-950 hover:text-violet-700 dark:text-slate-100 dark:hover:text-violet-300 ${FOCUS}`}>{r.title}</Link><p className="text-[13px] leading-5 text-slate-700 dark:text-slate-300">{r.reason}</p></div>)}
            </div>
          )}
        </div>

        <aside aria-labelledby="plan-talk" className={`${PANEL} self-start p-5 sm:p-6`}>
          <h4 id="plan-talk" className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><MessageCircle size={15} aria-hidden className="text-violet-600 dark:text-violet-400" />Préparer l’échange</h4>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Une conversation constructive, en trois temps.</p>
          <ol className="mt-4 space-y-4">
            <li className="flex gap-3"><span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">1</span><div><p className="text-[13px] font-semibold text-slate-950 dark:text-slate-100">Commencer par ce qui progresse</p><p className="mt-0.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{signs[0] ? `${signs[0].label}${signs[0].detail ? ` : ${signs[0].detail}` : ''}.` : groups.works[0] ? `${groups.works[0].label} : ${groups.works[0].finding}` : 'Reconnaître l’effort de participation aux simulations et aux formations.'}</p></div></li>
            <li className="flex gap-3"><span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">2</span><div><p className="text-[13px] font-semibold text-slate-950 dark:text-slate-100">Partager un constat factuel</p><p className="mt-0.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{first ? `${first.label} : ${first.finding}` : 'Aucun comportement à renforcer en priorité : partager l’évolution de l’indice.'}</p></div></li>
            <li className="flex gap-3"><span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-300">3</span><div><p className="text-[13px] font-semibold text-slate-950 dark:text-slate-100">Convenir d’un réflexe concret</p><p className="mt-0.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{first ? first.definition : 'Garder les bons réflexes : vérifier avant de cliquer, signaler au moindre doute.'}</p></div></li>
          </ol>
          {first && <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] leading-4 text-slate-600 dark:border-slate-800 dark:text-slate-400">Priorité de l’accompagnement : {BEHAVIOR_LABEL[first.key].toLowerCase()}.</p>}
        </aside>
      </div>
    </div>
  );
}
