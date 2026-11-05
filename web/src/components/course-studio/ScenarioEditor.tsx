"use client";

import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import {
  MAX_SCENARIO_CHOICES, MAX_SCENARIO_STEPS, MIN_SCENARIO_CHOICES, SCENARIO_CHANNELS, SCENARIO_CHANNEL_LABEL, SCENARIO_OUTCOMES, SCENARIO_OUTCOME_LABEL,
  createScenarioChoice, createScenarioStep, scenarioPublishIssues,
  type ScenarioChannel, type ScenarioChoice, type ScenarioItem, type ScenarioOutcome, type ScenarioStep,
} from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

const addButtonClass = 'inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25';
const OUTCOME_TINT: Record<ScenarioOutcome, string> = { continue: 'border-l-emerald-400', success: 'border-l-emerald-600', retry: 'border-l-amber-400', fail: 'border-l-rose-500' };

function ChoiceRow({ choice, letter, steps, ownStepId, onChange, onRemove, canRemove }: { choice: ScenarioChoice; letter: string; steps: ScenarioStep[]; ownStepId: string; onChange: (patch: Partial<ScenarioChoice>) => void; onRemove: () => void; canRemove: boolean }) {
  const targets = steps.filter((s) => s.id !== ownStepId);
  return (
    <li className={`space-y-2 rounded-lg border border-l-4 border-slate-200 dark:border-slate-800 p-3 ${OUTCOME_TINT[choice.outcome]}`}>
      <div className="flex items-start gap-2">
        <span className="mt-2 w-4 shrink-0 text-xs font-bold text-slate-400 dark:text-slate-500">{letter}</span>
        <input value={choice.text} onChange={(e) => onChange({ text: e.target.value })} maxLength={300} placeholder="Ce que l’apprenant choisit de faire" aria-label={`Choix ${letter}`} className={`${fieldClass} flex-1 text-[13px]`} />
        <button type="button" onClick={onRemove} disabled={!canRemove} aria-label={`Supprimer le choix ${letter}`} className="shrink-0 rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-0"><Trash2 size={14} /></button>
      </div>
      <div className="flex flex-wrap gap-2 pl-6">
        <select value={choice.outcome} onChange={(e) => onChange({ outcome: e.target.value as ScenarioOutcome })} aria-label={`Issue du choix ${letter}`} className={`${fieldClass} w-auto text-[13px]`}>
          {SCENARIO_OUTCOMES.map((o) => <option key={o} value={o}>{SCENARIO_OUTCOME_LABEL[o]}</option>)}
        </select>
        {choice.outcome === 'continue' && (
          <select value={choice.nextStepId ?? ''} onChange={(e) => onChange({ nextStepId: e.target.value || undefined })} aria-label={`Étape suivante du choix ${letter}`} className={`${fieldClass} w-auto min-w-0 flex-1 text-[13px]`}>
            <option value="">Mène à l’étape…</option>
            {targets.map((t) => <option key={t.id} value={t.id}>Étape {steps.indexOf(t) + 1}{t.speaker ? ` — ${t.speaker}` : ''}</option>)}
          </select>
        )}
      </div>
      <textarea value={choice.feedback} onChange={(e) => onChange({ feedback: e.target.value })} maxLength={2000} rows={2} placeholder="Ce que l’apprenant lit après ce choix : pourquoi c’est (ou non) la bonne action, et ce qu’elle entraîne." aria-label={`Retour du choix ${letter}`} className={`${fieldClass} ml-6 w-[calc(100%-1.5rem)] text-[13px]`} />
    </li>
  );
}

function StepCard({ step, number, steps, onChange, onRemove, canRemove }: { step: ScenarioStep; number: number; steps: ScenarioStep[]; onChange: (patch: Partial<ScenarioStep>) => void; onRemove: () => void; canRemove: boolean }) {
  const updateChoice = (id: string, patch: Partial<ScenarioChoice>) => onChange({ choices: step.choices.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const removeChoice = (id: string) => step.choices.length > MIN_SCENARIO_CHOICES && onChange({ choices: step.choices.filter((c) => c.id !== id) });
  const addChoice = () => step.choices.length < MAX_SCENARIO_CHOICES && onChange({ choices: [...step.choices, createScenarioChoice()] });
  return (
    <li className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 dark:bg-slate-700 text-[11px] text-white">{number}</span>{number === 1 ? 'Étape de départ' : `Étape ${number}`}</span>
        <button type="button" onClick={onRemove} disabled={!canRemove} aria-label={`Supprimer l’étape ${number}`} className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-0"><Trash2 size={15} /></button>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-[10rem_1fr]">
        <select value={step.channel} onChange={(e) => onChange({ channel: e.target.value as ScenarioChannel })} aria-label={`Canal de l’étape ${number}`} className={`${fieldClass} text-[13px]`}>
          {SCENARIO_CHANNELS.map((c) => <option key={c} value={c}>{SCENARIO_CHANNEL_LABEL[c]}</option>)}
        </select>
        <input value={step.speaker} onChange={(e) => onChange({ speaker: e.target.value })} maxLength={200} placeholder="Qui parle, ex. « Maître Lambert », se présentant comme l’avocat" aria-label={`Interlocuteur de l’étape ${number}`} className={`${fieldClass} text-[13px]`} />
      </div>
      <textarea value={step.situation} onChange={(e) => onChange({ situation: e.target.value })} maxLength={2000} rows={3} placeholder="La situation, telle que l’apprenant la vit (ce qu’il lit ou entend)." aria-label={`Situation de l’étape ${number}`} className={`${fieldClass} w-full text-[13px]`} />
      <input value={step.prompt} onChange={(e) => onChange({ prompt: e.target.value })} maxLength={200} placeholder="La question posée, ex. Que faites-vous ?" aria-label={`Question de l’étape ${number}`} className={`${fieldClass} w-full text-[13px] font-semibold`} />
      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Choix proposés</span>
          {step.choices.length < MAX_SCENARIO_CHOICES && <button type="button" onClick={addChoice} className={addButtonClass}><Plus size={12} aria-hidden />Ajouter un choix</button>}
        </div>
        <ul className="mt-2 space-y-2">
          {step.choices.map((choice, i) => <ChoiceRow key={choice.id} choice={choice} letter={String.fromCharCode(65 + i)} steps={steps} ownStepId={step.id} onChange={(patch) => updateChoice(choice.id, patch)} onRemove={() => removeChoice(choice.id)} canRemove={step.choices.length > MIN_SCENARIO_CHOICES} />)}
        </ul>
      </div>
    </li>
  );
}

/**
 * Editor of a SCENARIO: the setting, then its steps (the first one is where the learner starts), each with its choices. Every
 * choice says what it leads to — the next step, a second try, a bad outcome (resumed at the same decision) or the successful
 * end. Removing a step also clears the choices that pointed to it, so no branch is left leading nowhere.
 */
export function ScenarioEditor({ item, onChange }: { item: ScenarioItem; onChange: (item: ScenarioItem) => void }) {
  const updateStep = (id: string, patch: Partial<ScenarioStep>) => onChange({ ...item, steps: item.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const removeStep = (id: string) => item.steps.length > 1 && onChange({
    ...item,
    steps: item.steps.filter((s) => s.id !== id).map((s) => ({ ...s, choices: s.choices.map((c) => (c.nextStepId === id ? { ...c, nextStepId: undefined } : c)) })),
  });
  const addStep = () => item.steps.length < MAX_SCENARIO_STEPS && onChange({ ...item, steps: [...item.steps, createScenarioStep()] });
  const issues = scenarioPublishIssues([item]);

  return (
    <div className="space-y-5 p-6 sm:p-8">
      <div>
        <label htmlFor="scenario-title" className={labelClass}>Titre</label>
        <input id="scenario-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. 17 h 40 : le président insiste" className={`mt-1.5 ${fieldClass} text-base font-semibold`} />
      </div>
      <div>
        <label htmlFor="scenario-context" className={labelClass}>Mise en contexte</label>
        <textarea id="scenario-context" value={item.context} onChange={(e) => onChange({ ...item, context: e.target.value })} maxLength={2000} rows={2} placeholder="Qui est l’apprenant dans cette histoire, et ce qui vient de se passer." className={`mt-1.5 ${fieldClass} w-full`} />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Les étapes</span>
          {item.steps.length < MAX_SCENARIO_STEPS && <button type="button" onClick={addStep} className={addButtonClass}><Plus size={12} aria-hidden />Ajouter une étape</button>}
        </div>
        <p className={hintClass}>Chaque choix a une issue : bon choix (mène à une autre étape), à revoir (l’apprenant choisit à nouveau), mauvaise issue (les conséquences, puis reprise à la même décision) ou issue réussie (fin du scénario). Il faut au moins une issue réussie.</p>
        {issues.length > 0 && (
          <ul className="mt-2 space-y-1">
            {issues.map((issue) => <li key={issue} className="flex items-center gap-1.5 text-[11px] font-semibold leading-4 text-amber-600 dark:text-amber-400"><AlertTriangle size={12} className="shrink-0" aria-hidden />{issue}</li>)}
          </ul>
        )}
        <ol className="mt-3 space-y-3">
          {item.steps.map((step, i) => <StepCard key={step.id} step={step} number={i + 1} steps={item.steps} onChange={(patch) => updateStep(step.id, patch)} onRemove={() => removeStep(step.id)} canRemove={item.steps.length > 1} />)}
        </ol>
      </div>

      <div>
        <label htmlFor="scenario-debrief" className={labelClass}>À retenir (affiché une fois le scénario réussi)</label>
        <textarea id="scenario-debrief" value={item.debrief} onChange={(e) => onChange({ ...item, debrief: e.target.value })} maxLength={2000} rows={2} placeholder="La règle à emporter, en une ou deux phrases." className={`mt-1.5 ${fieldClass} w-full`} />
      </div>
    </div>
  );
}
