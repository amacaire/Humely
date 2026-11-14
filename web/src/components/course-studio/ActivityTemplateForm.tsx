"use client";

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { blankParameter, draftProblems, MAX_PARAMETERS, type ParameterDraft, type TemplateDraft } from '../../lib/activity-template-form';
import { DIFFICULTY_LABEL, TRAINING_CATEGORIES, type TrainingDifficulty } from '../../lib/training';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { fieldClass, hintClass, labelClass } from './field-styles';

const CATEGORY_OPTIONS: ChipOption<string>[] = TRAINING_CATEGORIES.map((c) => ({ value: c, label: c }));
const DIFFICULTY_OPTIONS: ChipOption<TrainingDifficulty>[] = (Object.keys(DIFFICULTY_LABEL) as TrainingDifficulty[]).map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }));
const KIND_OPTIONS: ChipOption<'text' | 'person'>[] = [{ value: 'text', label: 'Texte' }, { value: 'person', label: 'Personne (prénom et nom)' }];

function ParameterRow({ index, parameter, onChange, onRemove }: { index: number; parameter: ParameterDraft; onChange: (next: ParameterDraft) => void; onRemove: () => void }) {
  const [advanced, setAdvanced] = useState(parameter.aliases.length > 0);
  const id = `param-${index}`;
  return (
    <li className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Paramètre {index + 1}</span>
        <button type="button" onClick={onRemove} aria-label={`Supprimer le paramètre ${index + 1}`} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"><Trash2 size={14} aria-hidden /></button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor={`${id}-label`} className={labelClass}>Libellé affiché à l’auteur</label><input id={`${id}-label`} value={parameter.label} onChange={(e) => onChange({ ...parameter, label: e.target.value })} maxLength={60} placeholder="Ex. Nom du dirigeant" className={`mt-1.5 ${fieldClass}`} /></div>
        <div><label htmlFor={`${id}-default`} className={labelClass}>Texte remplacé dans l’activité</label><input id={`${id}-default`} value={parameter.defaultValue} onChange={(e) => onChange({ ...parameter, defaultValue: e.target.value })} maxLength={120} placeholder="Ex. Alexandre Petit" className={`mt-1.5 ${fieldClass}`} /><p className={hintClass}>Exactement tel qu’il est écrit dans l’activité : c’est aussi la valeur proposée par défaut.</p></div>
      </div>
      <div><span className={labelClass}>Type de valeur</span><div className="mt-1.5"><ChipGroup label="Type de valeur" options={KIND_OPTIONS} value={parameter.kind} onChange={(kind) => onChange({ ...parameter, kind })} /></div></div>
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <div><label htmlFor={`${id}-hint`} className={labelClass}>Aide (facultatif)</label><input id={`${id}-hint`} value={parameter.hint} onChange={(e) => onChange({ ...parameter, hint: e.target.value })} maxLength={200} className={`mt-1.5 ${fieldClass}`} /></div>
        <div><label htmlFor={`${id}-max`} className={labelClass}>Longueur max.</label><input id={`${id}-max`} type="number" min={2} max={120} value={parameter.maxLength} onChange={(e) => onChange({ ...parameter, maxLength: e.target.value })} className={`mt-1.5 ${fieldClass}`} /></div>
      </div>
      <div className="rounded-lg border border-slate-100 dark:border-slate-800">
        <button type="button" onClick={() => setAdvanced((v) => !v)} aria-expanded={advanced} className="w-full px-3 py-2 text-left text-[11px] font-bold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400">Formes dérivées (avancé) — {parameter.aliases.length}</button>
        {advanced && (
          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 p-3">
            <p className={hintClass}>Textes de l’activité qui doivent suivre la valeur saisie, par exemple « a.petit » pour « Alexandre Petit ». Le modèle utilise {'{value}'}, {'{first}'}, {'{last}'}, {'{initial}'}, avec :lower, :upper, :ascii (ex. {'{initial:lower}.{last:ascii:lower}'}). Il doit redonner le texte exact avec la valeur par défaut.</p>
            {parameter.aliases.map((alias, i) => (
              <div key={i} className="flex items-center gap-2">
                <input value={alias.literal} onChange={(e) => onChange({ ...parameter, aliases: parameter.aliases.map((a, j) => (j === i ? { ...a, literal: e.target.value } : a)) })} aria-label={`Forme ${i + 1} : texte dans l’activité`} placeholder="Texte dans l’activité" className={`${fieldClass} flex-1`} />
                <input value={alias.pattern} onChange={(e) => onChange({ ...parameter, aliases: parameter.aliases.map((a, j) => (j === i ? { ...a, pattern: e.target.value } : a)) })} aria-label={`Forme ${i + 1} : modèle`} placeholder="{initial:lower}.{last:ascii:lower}" className={`${fieldClass} flex-1 font-mono text-xs`} />
                <button type="button" onClick={() => onChange({ ...parameter, aliases: parameter.aliases.filter((_, j) => j !== i) })} aria-label={`Supprimer la forme ${i + 1}`} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"><Trash2 size={14} aria-hidden /></button>
              </div>
            ))}
            {parameter.aliases.length < 4 && <button type="button" onClick={() => onChange({ ...parameter, aliases: [...parameter.aliases, { literal: '', pattern: '' }] })} className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:underline dark:text-violet-300"><Plus size={12} aria-hidden />Ajouter une forme dérivée</button>}
          </div>
        )}
      </div>
    </li>
  );
}

/** How an activity is presented to organisations (name, description, objective, level, duration, theme) and which few values they may customise. */
export function ActivityTemplateForm({ draft, onChange, showProblems }: { draft: TemplateDraft; onChange: (draft: TemplateDraft) => void; showProblems: boolean }) {
  const problems = showProblems ? draftProblems(draft) : [];
  return (
    <div className="space-y-5">
      <div><label htmlFor="tpl-title" className={labelClass}>Nom</label><input id="tpl-title" value={draft.title} onChange={(e) => onChange({ ...draft, title: e.target.value })} maxLength={200} data-autofocus className={`mt-1.5 ${fieldClass}`} /></div>
      <div><label htmlFor="tpl-desc" className={labelClass}>Description</label><textarea id="tpl-desc" value={draft.description} onChange={(e) => onChange({ ...draft, description: e.target.value })} maxLength={500} rows={2} className={`mt-1.5 ${fieldClass}`} /><p className={hintClass}>Ce que l’apprenant vit, en une ou deux phrases.</p></div>
      <div><label htmlFor="tpl-obj" className={labelClass}>Objectif pédagogique</label><textarea id="tpl-obj" value={draft.objective} onChange={(e) => onChange({ ...draft, objective: e.target.value })} maxLength={500} rows={2} className={`mt-1.5 ${fieldClass}`} /></div>
      <div><span className={labelClass}>Thème</span><div className="mt-1.5"><ChipGroup label="Thème" options={CATEGORY_OPTIONS} value={draft.category} onChange={(category) => onChange({ ...draft, category })} /></div></div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><span className={labelClass}>Niveau</span><div className="mt-1.5"><ChipGroup label="Niveau" options={DIFFICULTY_OPTIONS} value={draft.difficulty} onChange={(difficulty) => onChange({ ...draft, difficulty })} /></div></div>
        <div><label htmlFor="tpl-min" className={labelClass}>Durée indicative (minutes)</label><input id="tpl-min" type="number" min={1} max={480} value={draft.durationMinutes} onChange={(e) => onChange({ ...draft, durationMinutes: e.target.value })} className={`mt-1.5 ${fieldClass} w-28`} /></div>
      </div>
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className={labelClass}>Paramètres personnalisables <span className="font-normal text-slate-400">({draft.parameters.length}/{MAX_PARAMETERS})</span></span>
          {draft.parameters.length < MAX_PARAMETERS && <button type="button" onClick={() => onChange({ ...draft, parameters: [...draft.parameters, blankParameter()] })} className="inline-flex min-h-7 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={12} aria-hidden />Ajouter</button>}
        </div>
        <p className={hintClass}>Trois à cinq au plus, seulement si cela vaut la peine. Sans paramètre, l’activité est prête à l’emploi.</p>
        <ul className="mt-2 space-y-3">{draft.parameters.map((parameter, index) => <ParameterRow key={index} index={index} parameter={parameter} onChange={(next) => onChange({ ...draft, parameters: draft.parameters.map((p, i) => (i === index ? next : p)) })} onRemove={() => onChange({ ...draft, parameters: draft.parameters.filter((_, i) => i !== index) })} />)}</ul>
      </div>
      {problems.length > 0 && <ul role="alert" className="space-y-1 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 dark:bg-rose-500/15 dark:text-rose-300">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
    </div>
  );
}
