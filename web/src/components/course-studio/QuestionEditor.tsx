"use client";

import { AlertTriangle, CheckCircle2, Plus, Trash2, XCircle } from 'lucide-react';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { MAX_QUESTION_OPTIONS, MIN_QUESTION_OPTIONS, QUESTION_KIND_LABEL, QUESTION_KINDS, newItemId, type QuestionItem, type QuestionKind } from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

const KIND_OPTIONS: ChipOption<QuestionKind>[] = QUESTION_KINDS.map((kind) => ({ value: kind, label: QUESTION_KIND_LABEL[kind] }));

function changeKind(item: QuestionItem, kind: QuestionKind): QuestionItem {
  if (kind === 'TRUE_FALSE') return { ...item, kind, options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }], correctOptionIds: [] };
  if (item.kind === 'TRUE_FALSE') return { ...item, kind, options: [{ id: newItemId('opt'), text: '' }, { id: newItemId('opt'), text: '' }], correctOptionIds: [] };
  // SINGLE <-> MULTIPLE: same freeform options, but a SINGLE answer can only ever keep its first correct id.
  return { ...item, kind, correctOptionIds: kind === 'SINGLE' ? item.correctOptionIds.slice(0, 1) : item.correctOptionIds };
}

/**
 * The most structured editor in the studio: options, the correct answer(s), and — deliberately prominent, not an afterthought
 * — the feedback shown after answering (§13/§14: a course that only says "correct/incorrect" doesn't teach anything).
 */
export function QuestionEditor({ item, onChange, answerMissingError = false }: { item: QuestionItem; onChange: (item: QuestionItem) => void; /** True right after a save was refused because no option here is marked correct — see Studio.tsx's `trySave`. */ answerMissingError?: boolean }) {
  const missingAnswer = item.correctOptionIds.length === 0;
  const showAnswerError = answerMissingError && missingAnswer;
  const toggleCorrect = (optionId: string) => {
    if (item.kind === 'MULTIPLE') {
      const set = new Set(item.correctOptionIds);
      if (set.has(optionId)) set.delete(optionId); else set.add(optionId);
      onChange({ ...item, correctOptionIds: [...set] });
    } else {
      onChange({ ...item, correctOptionIds: [optionId] });
    }
  };

  const updateOptionText = (optionId: string, text: string) => onChange({ ...item, options: item.options.map((o) => (o.id === optionId ? { ...o, text } : o)) });
  const addOption = () => item.options.length < MAX_QUESTION_OPTIONS && onChange({ ...item, options: [...item.options, { id: newItemId('opt'), text: '' }] });
  const removeOption = (optionId: string) => item.options.length > MIN_QUESTION_OPTIONS && onChange({ ...item, options: item.options.filter((o) => o.id !== optionId), correctOptionIds: item.correctOptionIds.filter((id) => id !== optionId) });

  return (
    <div className="space-y-5 p-6 sm:p-8">
      <div>
        <span className={labelClass}>Type de question</span>
        <div className="mt-1.5"><ChipGroup label="Type de question" options={KIND_OPTIONS} value={item.kind} onChange={(kind) => onChange(changeKind(item, kind))} /></div>
      </div>

      <div>
        <label htmlFor="prompt" className={labelClass}>Question</label>
        <input id="prompt" value={item.prompt} onChange={(e) => onChange({ ...item, prompt: e.target.value })} maxLength={200} placeholder="Ex. Que faites-vous face à ce message ?" className={`mt-1.5 ${fieldClass} text-base font-semibold`} />
      </div>

      <div>
        <label htmlFor="description" className={labelClass}>Précisions (facultatif)</label>
        <textarea id="description" value={item.description} onChange={(e) => onChange({ ...item, description: e.target.value })} maxLength={2000} rows={2} className={`mt-1.5 ${fieldClass}`} />
      </div>

      <div className={showAnswerError ? 'rounded-xl ring-2 ring-rose-300 dark:ring-rose-700 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Réponses {item.kind === 'MULTIPLE' ? '— cliquez pour marquer chaque bonne réponse' : '— cliquez pour choisir la bonne réponse'}</span>
          {item.kind !== 'TRUE_FALSE' && item.options.length < MAX_QUESTION_OPTIONS && (
            <button type="button" onClick={addOption} className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={12} aria-hidden />Ajouter</button>
          )}
        </div>
        <ul className="mt-2 space-y-1.5">
          {item.options.map((option) => {
            const correct = item.correctOptionIds.includes(option.id);
            const CorrectIcon = correct ? CheckCircle2 : XCircle;
            return (
              <li key={option.id} className="flex items-center gap-2">
                <button type="button" onClick={() => toggleCorrect(option.id)} aria-pressed={correct} aria-label={correct ? 'Bonne réponse — cliquez pour changer' : 'Mauvaise réponse — cliquez pour marquer comme bonne réponse'} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${correct ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-500/10 text-rose-400 dark:text-rose-500 hover:border-rose-300 dark:hover:border-rose-800 hover:text-rose-500 dark:hover:text-rose-400'}`}>
                  <CorrectIcon size={16} aria-hidden />
                </button>
                <input
                  value={option.text}
                  onChange={(e) => updateOptionText(option.id, e.target.value)}
                  disabled={item.kind === 'TRUE_FALSE'}
                  maxLength={200}
                  placeholder="Texte de la réponse"
                  className={`${fieldClass} flex-1 disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400`}
                />
                {item.kind !== 'TRUE_FALSE' && (
                  <button type="button" onClick={() => removeOption(option.id)} disabled={item.options.length <= MIN_QUESTION_OPTIONS} aria-label="Supprimer cette réponse" className="rounded-lg p-1.5 text-slate-300 dark:text-slate-600 hover:text-rose-600 disabled:opacity-0"><Trash2 size={15} /></button>
                )}
              </li>
            );
          })}
        </ul>
        {showAnswerError ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold leading-4 text-rose-600 dark:text-rose-400"><AlertTriangle size={12} className="shrink-0" aria-hidden />Aucune bonne réponse choisie — cette question ne peut pas être enregistrée.</p>
        ) : missingAnswer && (
          <p className={hintClass}>Choisissez la bonne réponse en cliquant sur le cercle à gauche.</p>
        )}
      </div>

      <div className="grid gap-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800 p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="explanationCorrect" className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={13} aria-hidden />Si la personne répond bien</label>
          <textarea id="explanationCorrect" value={item.explanationCorrect} onChange={(e) => onChange({ ...item, explanationCorrect: e.target.value })} maxLength={2000} rows={3} placeholder="Pourquoi c’est la bonne réponse…" className={`mt-1.5 ${fieldClass}`} />
        </div>
        <div>
          <label htmlFor="explanationIncorrect" className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400"><XCircle size={13} aria-hidden />Si la personne se trompe</label>
          <textarea id="explanationIncorrect" value={item.explanationIncorrect} onChange={(e) => onChange({ ...item, explanationIncorrect: e.target.value })} maxLength={2000} rows={3} placeholder="Ce qu’il fallait retenir…" className={`mt-1.5 ${fieldClass}`} />
        </div>
      </div>
    </div>
  );
}
