"use client";

import { ArrowRight } from 'lucide-react';
import type { UiDict } from '../../lib/learning-i18n';
import type { TeachableMoment } from '../../lib/learning-types';
import { LearningSection, PrimaryButton, SecondaryButton } from './ui';

type Props = { moment: TeachableMoment; ui: UiDict; onContinue: () => void; onBack: () => void };

/**
 * What the attacker wanted, the 5 questions and the 10-second reflex — all from the moment's content. A fourth section,
 * "Anatomie d'un message de phishing", used to sit between these: generic, scenario-agnostic boilerplate (never authored
 * per-scenario, unlike attackerGoal) that restated the same trust→urgency→action→goal chain as attackerGoal in different
 * words. Three distinct angles (why it works / what to ask / what to do) teach better than four overlapping ones — see
 * docs/features/post-phishing-learning.md.
 */
export function ReflexStep({ moment, ui, onContinue, onBack }: Props) {
  return (
    <div className="space-y-5">
      <LearningSection title={ui.attackerGoalTitle}>
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-6 text-slate-800 dark:text-slate-200">
          {moment.attackerGoal.steps.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              {index > 0 && <ArrowRight size={14} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />}{step}
            </li>
          ))}
        </ol>
        {moment.attackerGoal.note && <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{moment.attackerGoal.note}</p>}
      </LearningSection>

      <LearningSection title={ui.fiveTitle}>
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          {moment.fiveQuestions.map((item) => (
            <div key={item.key} className="flex gap-3 py-2 text-sm leading-6 first:pt-0 last:pb-0">
              <dt className="w-24 shrink-0 font-semibold text-slate-950 dark:text-slate-50">{item.question}</dt>
              <dd className="min-w-0 text-slate-700 dark:text-slate-300">{item.text}</dd>
            </div>
          ))}
        </dl>
      </LearningSection>

      <LearningSection title={moment.reflex.title || ui.reflexTitle}>
        <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{moment.reflex.text}</p>
        <ol className="mt-3 grid gap-4 sm:grid-cols-4">
          {moment.reflex.steps.map((step) => (
            <li key={step.title} className="border-t-2 border-(--lx-accent) pt-2">
              <p className="text-sm font-semibold text-slate-950 dark:text-slate-50">{step.title}</p>
              <p className="mt-0.5 text-sm leading-5 text-slate-600 dark:text-slate-400">{step.text}</p>
            </li>
          ))}
        </ol>
      </LearningSection>

      <div className="flex items-center justify-between gap-3">
        <SecondaryButton onClick={onBack}>{ui.back}</SecondaryButton>
        <PrimaryButton onClick={onContinue}>{ui.continue}</PrimaryButton>
      </div>
    </div>
  );
}
