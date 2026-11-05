"use client";

import { ChevronDown, ShieldCheck } from 'lucide-react';
import type { EnabledHub } from '../../lib/gamification-types';
import { CYBER_MONTH_TITLE, CyberMonthMedal } from './CyberMonthMedal';
import { ManagerVisibilityNote } from './ManagerVisibilityNote';

const FAMILY_TITLES = { REFLEX: 'Réflexes', LEARNING: 'Formation', CHALLENGE: 'Défis' } as const;

/** The rules, in one place, generated from the server's configuration: how an action turns into points, and what the title requires. */
export function HowItWorks({ hub }: { hub: EnabledHub }) {
  const s = hub.ruleSummary;
  return (
    <details className="group rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-violet-500 [&::-webkit-details-marker]:hidden">
        <span><span className="block text-lg font-bold text-slate-950 dark:text-slate-100">Comment sont calculés les points ?</span><span className="block text-sm text-slate-500 dark:text-slate-400">Barème, plafonds, bonus, départage et conditions du titre.</span></span>
        <ChevronDown size={20} aria-hidden className="shrink-0 text-slate-400 dark:text-slate-500 transition group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Barème</h3>
          {(['REFLEX', 'LEARNING', 'CHALLENGE'] as const).map((family) => (
            <div key={family} className="mt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">{FAMILY_TITLES[family]}</p>
              <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {hub.rules.filter((r) => r.family === family).map((r) => (
                  <li key={r.label} className="flex items-start justify-between gap-3 py-2"><span><span className="font-medium text-slate-800 dark:text-slate-200">{r.label}</span>{r.note && <span className="block text-xs text-slate-500 dark:text-slate-400">{r.note}</span>}</span><span className="shrink-0 font-bold tabular-nums text-slate-900 dark:text-slate-100">{r.points}</span></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="space-y-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Un score qui récompense le comportement, pas le volume</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Chaque type d’action rapporte <strong>plein tarif jusqu’à {s.fullValueActions} fois par semaine</strong>, la moitié jusqu’à {s.reducedValueActions}, puis plus rien : recevoir plus de simulations ou de cours ne peut pas acheter une place.</li>
              <li><strong>Régularité</strong> : +{s.regularityPerWeekPercent} % par semaine active supplémentaire, jusqu’à +{s.regularityMaxPercent} %.</li>
              <li><strong>Variété</strong> : jusqu’à +{s.varietyMaxPercent} % en mêlant réflexes, formation et défis.</li>
              <li>Les bonus s’additionnent sans jamais dépasser <strong>×{s.maxMultiplier}</strong>. Les badges récompensent, mais ne comptent pas dans le classement.</li>
            </ul>
          </div>
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><CyberMonthMedal size="xs" decorative />{CYBER_MONTH_TITLE}</h3>
            <p className="mt-2">Décerné à la personne <strong>n°1 d’un mois clôturé</strong>, avec au moins <strong>{s.titleMinParticipants} participants</strong> et <strong>{s.titleMinScore} points</strong>. En cas d’égalité : la régularité, puis le premier arrivé. Il peut être gagné plusieurs fois.</p>
          </div>
          <p className="flex items-start gap-2 rounded-2xl bg-slate-50 dark:bg-slate-800 p-3.5 text-xs leading-5 text-slate-600 dark:text-slate-400"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-emerald-600" />Seules les personnes qui ont choisi de participer apparaissent sur le podium, dans le classement et au palmarès ; chacun peut arrêter à tout moment. Ces points mesurent l’engagement et la progression, jamais le risque. Aucun classement n’affiche d’erreur ou de clic, et les conditions d’utilisation d’Humely interdisent à votre organisation de s’en servir pour sanctionner qui que ce soit.</p>
          <ManagerVisibilityNote managerNames={hub.settings.managerNames === true} className="rounded-2xl border border-slate-200 p-3.5 dark:border-slate-700" />
        </div>
      </div>
    </details>
  );
}
