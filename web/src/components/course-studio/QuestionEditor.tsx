"use client";

import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronDown, Plus, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { MAX_HINT_LENGTH, MAX_OPTION_FEEDBACK_LENGTH, MAX_QUESTION_ATTEMPTS, MAX_QUESTION_OPTIONS, MAX_QUESTION_POINTS, MIN_QUESTION_OPTIONS, QUESTION_KIND_LABEL, QUESTION_KINDS, newItemId, type QuestionItem, type QuestionKind } from '../../lib/course-content';
import { fieldClass, hintClass, labelClass } from './field-styles';

const KIND_OPTIONS: ChipOption<QuestionKind>[] = QUESTION_KINDS.map((kind) => ({ value: kind, label: QUESTION_KIND_LABEL[kind] }));
const ATTEMPT_OPTIONS: ChipOption<string>[] = Array.from({ length: MAX_QUESTION_ATTEMPTS }, (_, i) => ({ value: String(i + 1), label: i === 0 ? '1 (par défaut)' : String(i + 1) }));

/** Keeps the question in the same canonical shape the server stores: a setting at its default value is removed, not written. */
function canonical(item: QuestionItem): QuestionItem {
  const next: QuestionItem = { ...item };
  if (!next.hint?.trim()) delete next.hint;
  if (next.points === undefined || next.points <= 1) delete next.points;
  if (!next.difficulty) delete next.difficulty;
  if (next.maxAttempts === undefined || next.maxAttempts <= 1) delete next.maxAttempts;
  if (!next.shuffle || next.kind === 'TRUE_FALSE' || next.kind === 'ORDERING') delete next.shuffle;
  if (next.required !== false) delete next.required;
  if (next.optionFeedback) {
    const ids = new Set(next.options.map((o) => o.id));
    const kept = Object.fromEntries(Object.entries(next.optionFeedback).filter(([id, text]) => ids.has(id) && text.trim()));
    if (Object.keys(kept).length > 0) next.optionFeedback = kept; else delete next.optionFeedback;
  }
  return next;
}

function changeKind(item: QuestionItem, kind: QuestionKind): QuestionItem {
  if (kind === 'ORDERING') {
    // Keep the options already written (they become the steps, in the order they are in); an ordering question needs at least two.
    const options = item.kind === 'TRUE_FALSE' ? [] : item.options;
    const padded = [...options, ...Array.from({ length: Math.max(0, MIN_QUESTION_OPTIONS - options.length) }, () => ({ id: newItemId('opt'), text: '' }))];
    return canonical({ ...item, kind, options: padded, correctOptionIds: padded.map((o) => o.id), shuffle: false });
  }
  if (item.kind === 'ORDERING') return canonical({ ...item, kind, correctOptionIds: [] });
  if (kind === 'TRUE_FALSE') return canonical({ ...item, kind, options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }], correctOptionIds: [], optionFeedback: undefined, shuffle: false });
  if (item.kind === 'TRUE_FALSE') return canonical({ ...item, kind, options: [{ id: newItemId('opt'), text: '' }, { id: newItemId('opt'), text: '' }], correctOptionIds: [], optionFeedback: undefined });
  // SINGLE <-> MULTIPLE: same freeform options, but a SINGLE answer can only ever keep its first correct id.
  return { ...item, kind, correctOptionIds: kind === 'SINGLE' ? item.correctOptionIds.slice(0, 1) : item.correctOptionIds };
}

/**
 * The most structured editor in the studio: options, the correct answer(s), and — deliberately prominent, not an afterthought
 * — the feedback shown after answering (§13/§14: a course that only says "correct/incorrect" doesn't teach anything).
 */
export function QuestionEditor({ item, onChange: onChangeRaw, answerMissingError = false }: { item: QuestionItem; onChange: (item: QuestionItem) => void; /** True right after a save was refused because no option here is marked correct — see Studio.tsx's `trySave`. */ answerMissingError?: boolean }) {
  const [advancedOpen, setAdvancedOpen] = useState(Boolean(item.hint || item.points || item.maxAttempts || item.shuffle || item.required === false || item.optionFeedback));
  // An ordering question's right answer IS the order of its options: kept in step here, never authored apart.
  const onChange = (next: QuestionItem) => onChangeRaw(next.kind === 'ORDERING' ? { ...next, correctOptionIds: next.options.map((o) => o.id) } : next);
  const ordering = item.kind === 'ORDERING';
  const moveOption = (optionId: string, by: -1 | 1) => {
    const i = item.options.findIndex((o) => o.id === optionId);
    const j = i + by;
    if (i < 0 || j < 0 || j >= item.options.length) return;
    const options = [...item.options];
    [options[i], options[j]] = [options[j], options[i]];
    onChange({ ...item, options });
  };
  const set = (changes: Partial<QuestionItem>) => onChange(canonical({ ...item, ...changes }));
  const missingAnswer = !ordering && item.correctOptionIds.length === 0;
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
  const removeOption = (optionId: string) => item.options.length > MIN_QUESTION_OPTIONS && onChange(canonical({ ...item, options: item.options.filter((o) => o.id !== optionId), correctOptionIds: item.correctOptionIds.filter((id) => id !== optionId) }));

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
        <label htmlFor="description" className={labelClass}>Situation ou précisions (facultatif)</label>
        <textarea id="description" value={item.description} onChange={(e) => onChange({ ...item, description: e.target.value })} maxLength={2000} rows={2} placeholder="Ex. Vous recevez un e-mail de votre directeur qui demande un virement urgent." className={`mt-1.5 ${fieldClass}`} />
        <p className={hintClass}>Affichée sous la question : utile pour poser une mise en situation.</p>
      </div>

      <div className={showAnswerError ? 'rounded-xl ring-2 ring-rose-300 dark:ring-rose-700 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}>
        <div className="flex items-center justify-between">
          <span className={labelClass}>Réponses {ordering ? '— écrivez-les dans le bon ordre : l’apprenant les verra mélangées' : item.kind === 'MULTIPLE' ? '— cliquez pour marquer chaque bonne réponse' : '— cliquez pour choisir la bonne réponse'}</span>
          {item.kind !== 'TRUE_FALSE' && item.options.length < MAX_QUESTION_OPTIONS && (
            <button type="button" onClick={addOption} className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg bg-violet-50 dark:bg-violet-500/15 px-2.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/25"><Plus size={12} aria-hidden />Ajouter</button>
          )}
        </div>
        <ul className="mt-2 space-y-1.5">
          {item.options.map((option, position) => {
            const correct = item.correctOptionIds.includes(option.id);
            const CorrectIcon = correct ? CheckCircle2 : XCircle;
            return (
              <li key={option.id} className="flex items-center gap-2">
                {ordering ? (
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{position + 1}</span>
                ) : (
                <button type="button" onClick={() => toggleCorrect(option.id)} aria-pressed={correct} aria-label={correct ? 'Bonne réponse — cliquez pour changer' : 'Mauvaise réponse — cliquez pour marquer comme bonne réponse'} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${correct ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-500/10 text-rose-400 dark:text-rose-500 hover:border-rose-300 dark:hover:border-rose-800 hover:text-rose-500 dark:hover:text-rose-400'}`}>
                  <CorrectIcon size={16} aria-hidden />
                </button>
                )}
                <input
                  value={option.text}
                  onChange={(e) => updateOptionText(option.id, e.target.value)}
                  disabled={item.kind === 'TRUE_FALSE'}
                  maxLength={200}
                  placeholder="Texte de la réponse"
                  className={`${fieldClass} flex-1 disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-400`}
                />
                {ordering && (
                  <>
                    <button type="button" onClick={() => moveOption(option.id, -1)} disabled={position === 0} aria-label={`Monter l’étape ${position + 1}`} className="rounded-lg p-1.5 text-slate-400 hover:text-violet-600 disabled:opacity-30"><ArrowUp size={15} aria-hidden /></button>
                    <button type="button" onClick={() => moveOption(option.id, 1)} disabled={position === item.options.length - 1} aria-label={`Descendre l’étape ${position + 1}`} className="rounded-lg p-1.5 text-slate-400 hover:text-violet-600 disabled:opacity-30"><ArrowDown size={15} aria-hidden /></button>
                  </>
                )}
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

      <div className="rounded-xl border border-slate-100 dark:border-slate-800">
        <button type="button" onClick={() => setAdvancedOpen((v) => !v)} aria-expanded={advancedOpen} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800/60 focus-visible:ring-2 focus-visible:ring-violet-400">
          <span>Options avancées <span className="font-medium text-slate-400 dark:text-slate-500">— points, essais, indice, commentaires par réponse</span></span>
          <ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${advancedOpen ? 'rotate-180' : ''}`} />
        </button>
        {advancedOpen && (
          <div className="space-y-5 border-t border-slate-100 dark:border-slate-800 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={`points-${item.id}`} className={labelClass}>Points</label>
                <input id={`points-${item.id}`} type="number" min={1} max={MAX_QUESTION_POINTS} value={item.points ?? 1} onChange={(e) => { const n = Math.round(Number(e.target.value)); set({ points: Number.isFinite(n) ? Math.min(MAX_QUESTION_POINTS, Math.max(1, n)) : 1 }); }} className={`mt-1.5 w-24 ${fieldClass}`} />
                <p className={hintClass}>Poids de la question dans la note finale (1 par défaut).</p>
              </div>
              <div>
                <span className={labelClass}>Nombre d’essais</span>
                <div className="mt-1.5"><ChipGroup label="Nombre d’essais" options={ATTEMPT_OPTIONS} value={String(item.maxAttempts ?? 1)} onChange={(n) => set({ maxAttempts: Number(n) })} /></div>
                <p className={hintClass}>Avec plusieurs essais, une mauvaise réponse n’est pas corrigée tout de suite.</p>
              </div>
            </div>
            <div>
              <label htmlFor={`hint-${item.id}`} className={labelClass}>Indice (facultatif)</label>
              <input id={`hint-${item.id}`} value={item.hint ?? ''} onChange={(e) => set({ hint: e.target.value })} maxLength={MAX_HINT_LENGTH} placeholder="Ex. Regardez le nom de domaine, pas le nom affiché." className={`mt-1.5 ${fieldClass}`} />
              <p className={hintClass}>L’apprenant le demande avant de répondre. Ne donnez pas la réponse.</p>
            </div>
            <div className="space-y-3">
              {item.kind !== 'TRUE_FALSE' && !ordering && (
                <label className="flex items-start justify-between gap-3">
                  <span><span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Mélanger les réponses</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">L’ordre change d’un apprenant à l’autre, et d’une tentative à l’autre.</span></span>
                  <input type="checkbox" role="switch" checked={Boolean(item.shuffle)} onChange={(e) => set({ shuffle: e.target.checked })} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
                </label>
              )}
              <label className="flex items-start justify-between gap-3">
                <span><span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Question obligatoire</span><span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Désactivée, l’apprenant peut continuer sans répondre (la question rapporte alors 0 point).</span></span>
                <input type="checkbox" role="switch" checked={item.required !== false} onChange={(e) => set({ required: e.target.checked })} className="mt-1 h-5 w-9 shrink-0 accent-violet-600" />
              </label>
            </div>
            <div>
              <span className={labelClass}>Commentaire par réponse (facultatif)</span>
              <p className={hintClass}>Affiché après la réponse, en plus de l’explication : pourquoi cette proposition est juste ou tentante.</p>
              <ul className="mt-2 space-y-2">
                {item.options.map((option, index) => (
                  <li key={option.id}>
                    <label htmlFor={`fb-${option.id}`} className="mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400">{option.text.trim() || `Réponse ${index + 1}`}</label>
                    <input id={`fb-${option.id}`} value={item.optionFeedback?.[option.id] ?? ''} onChange={(e) => set({ optionFeedback: { ...item.optionFeedback, [option.id]: e.target.value } })} maxLength={MAX_OPTION_FEEDBACK_LENGTH} className={fieldClass} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
