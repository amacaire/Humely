"use client";

import { BookOpen, ChevronRight, EyeOff, Scale, ShieldCheck, Sparkles, Target } from 'lucide-react';
import type { EnabledHub } from '../../lib/gamification-types';
import { Drawer } from '../ui/Drawer';
import { CYBER_MONTH_TITLE, CyberMonthMedal } from './CyberMonthMedal';
import { SURFACE } from './league-ui';
import { ManagerVisibilityNote } from './ManagerVisibilityNote';

const FAMILIES = [
  { id: 'REFLEX', title: 'Réflexes', blurb: 'Signaler, ne pas cliquer sur une simulation.' },
  { id: 'LEARNING', title: 'Formation', blurb: 'Terminer un cours, un parcours, réussir un quiz.' },
  { id: 'CHALLENGE', title: 'Défis', blurb: 'Relever les défis proposés.' },
] as const;

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-slate-100 pt-6 first:border-t-0 first:pt-0 dark:border-slate-800">
      <h3 className="flex items-center gap-2 text-base font-bold text-slate-950 dark:text-slate-100"><span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{icon}</span>{title}</h3>
      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-700 dark:text-slate-300">{children}</div>
    </section>
  );
}

/** A bar split in the real proportions of the bonuses: regularity up to +15 %, variety up to +20 %, together never above ×1.35. */
function MultiplierBar({ regularity, variety, max }: { regularity: number; variety: number; max: number }) {
  const total = regularity + variety;
  return (
    <figure>
      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`Régularité jusqu’à +${regularity} %, variété jusqu’à +${variety} %, soit au plus ×${max}`}>
        <span className="bg-violet-500" style={{ width: `${(regularity / total) * 100}%` }} />
        <span className="bg-violet-300 dark:bg-violet-700" style={{ width: `${(variety / total) * 100}%` }} />
      </div>
      <figcaption className="mt-2 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-violet-500" />Régularité : jusqu’à +{regularity} %</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full bg-violet-300 dark:bg-violet-700" />Variété : jusqu’à +{variety} %</span>
        <span className="font-semibold text-slate-900 dark:text-slate-100">Maximum : ×{max}</span>
      </figcaption>
    </figure>
  );
}

/** The three steps of the weekly limit, for one type of action. */
function LimitSteps({ full, reduced }: { full: number; reduced: number }) {
  const steps = [
    { range: full === 1 ? '1re action' : `1re à ${full}e action`, value: 'Plein tarif', tone: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200' },
    { range: `${full + 1}e à ${reduced}e`, value: 'La moitié des points', tone: 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200' },
    { range: `Au-delà de ${reduced}`, value: 'Plus de points', tone: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200' },
  ];
  return (
    <ol className="grid gap-2 sm:grid-cols-3" aria-label="Paliers hebdomadaires pour un même type d’action">
      {steps.map((s) => <li key={s.range} className={`rounded-xl px-3 py-2.5 ${s.tone}`}><span className="block text-xs">{s.range} dans la semaine</span><span className="block text-sm font-bold">{s.value}</span></li>)}
    </ol>
  );
}

/** The rules of the game, in five short parts generated from the server's configuration — what earns points, the bonuses, the limits, the title, and what stays private. */
export function RulesPanel({ hub, open, onClose }: { hub: EnabledHub; open: boolean; onClose: () => void }) {
  const s = hub.ruleSummary;
  return (
    <Drawer open={open} onClose={onClose} title="Règles du jeu" subtitle="Comment les points sont gagnés, et ce qui reste privé.">
      <div className="space-y-6 pb-6">
        <Section icon={<Sparkles size={15} />} title="1. Ce qui rapporte des points">
          {FAMILIES.map((f) => {
            const rules = hub.rules.filter((r) => r.family === f.id);
            if (rules.length === 0) return null;
            return (
              <div key={f.id}>
                <p className="flex items-baseline justify-between gap-3"><span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">{f.title}</span><span className="text-xs text-slate-500 dark:text-slate-400">{f.blurb}</span></p>
                <ul className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                  {rules.map((r) => <li key={r.label} className="flex items-start justify-between gap-3 py-2"><span><span className="font-medium text-slate-900 dark:text-slate-100">{r.label}</span>{r.note && <span className="block text-xs text-slate-600 dark:text-slate-400">{r.note}</span>}</span><span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">{r.points}</span></li>)}
                </ul>
              </div>
            );
          })}
        </Section>

        <Section icon={<Target size={15} />} title="2. Les bonus">
          <p><strong>Régularité</strong> : +{s.regularityPerWeekPercent} % pour chaque semaine active en plus, jusqu’à +{s.regularityMaxPercent} %. Être présent quelques minutes chaque semaine vaut mieux qu’un seul coup d’éclat.</p>
          <p><strong>Variété</strong> : jusqu’à +{s.varietyMaxPercent} % en mêlant réflexes, formation et défis dans le mois.</p>
          <MultiplierBar regularity={s.regularityMaxPercent} variety={s.varietyMaxPercent} max={s.maxMultiplier} />
          <p className="text-xs text-slate-600 dark:text-slate-400">Les bonus s’additionnent sans jamais dépasser ×{s.maxMultiplier}. Les points de badge récompensent, mais ne comptent pas dans le classement.</p>
        </Section>

        <Section icon={<Scale size={15} />} title="3. Les limites">
          <p>Pour que recevoir plus de simulations ou de cours ne puisse pas acheter une place, chaque <strong>type d’action</strong> rapporte moins au fil de la semaine :</p>
          <LimitSteps full={s.fullValueActions} reduced={s.reducedValueActions} />
        </Section>

        <Section icon={<CyberMonthMedal size="xs" decorative />} title={`4. ${CYBER_MONTH_TITLE}`}>
          <p>Décerné à la personne <strong>n° 1 d’un mois clôturé</strong>, avec au moins <strong>{s.titleMinParticipants} participants</strong> et <strong>{s.titleMinScore} points</strong>. Il peut être gagné plusieurs fois.</p>
          <p>En cas d’égalité, l’ordre est : <strong>les points</strong>, puis <strong>la régularité</strong> (les semaines actives), puis <strong>le premier arrivé</strong>.</p>
          <p>La <strong>plus belle progression</strong> récompense, hors podium, le plus fort gain de points par rapport au mois précédent (au moins {s.risingMinScore} points chaque mois).</p>
        </Section>

        <Section icon={<ShieldCheck size={15} />} title="5. Ce qui reste privé">
          <ul className="space-y-2">
            <li className="flex items-start gap-2"><ShieldCheck size={15} aria-hidden className="mt-1 shrink-0 text-emerald-600" />Seules les personnes qui ont choisi de participer apparaissent sur le podium, dans le classement et au palmarès ; chacun peut arrêter à tout moment.</li>
            <li className="flex items-start gap-2"><EyeOff size={15} aria-hidden className="mt-1 shrink-0 text-slate-500" />Ces points mesurent l’engagement et la progression : jamais un niveau de risque. Aucun classement n’affiche une erreur, un clic ou une saisie d’identifiants.</li>
          </ul>
          <ManagerVisibilityNote managerNames={hub.settings.managerNames === true} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700" />
        </Section>
      </div>
    </Drawer>
  );
}

/** The quiet entry to the rules at the bottom of the page: the rules are one click away, never in the way. */
export function RulesEntry({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={`${SURFACE} flex w-full items-center justify-between gap-4 p-5 text-left outline-offset-2 hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-violet-500 dark:hover:border-violet-500`}>
      <span className="flex items-center gap-3"><span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><BookOpen size={18} /></span><span><span className="block text-base font-bold text-slate-950 dark:text-slate-100">Comment sont calculés les points ?</span><span className="block text-sm text-slate-600 dark:text-slate-400">Barème, bonus, limites, titre et confidentialité, en cinq parties courtes.</span></span></span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-slate-400" />
    </button>
  );
}
