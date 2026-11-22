"use client";

import { ArrowDown, ArrowUp, Check, CheckCircle2, ChevronDown, CircleDot, Eye, ListChecks, ListOrdered, MessageSquarePlus, Plus, SlidersHorizontal, ToggleLeft, Trash2, Undo2, XCircle, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MAX_HINT_LENGTH, MAX_OPTION_FEEDBACK_LENGTH, MAX_QUESTION_ATTEMPTS, MAX_QUESTION_OPTIONS, MAX_QUESTION_POINTS, MIN_QUESTION_OPTIONS, QUESTION_KIND_LABEL, QUESTION_KINDS, newItemId, type QuestionItem, type QuestionKind } from '../../lib/course-content';
import { ActionMenu } from './ActionMenu';
import { Modal } from '../ui/Modal';
import { fieldLgClass, hintLgClass, labelLgClass } from './field-styles';
import { requirements } from './question-quality';
import { QuestionChecklist, QuestionPreview } from './QuestionPanels';

const KIND_META: Record<QuestionKind, { icon: LucideIcon; hint: string }> = {
  SINGLE: { icon: CircleDot, hint: 'L’apprenant choisit une seule réponse.' },
  MULTIPLE: { icon: ListChecks, hint: 'L’apprenant peut cocher plusieurs réponses.' },
  TRUE_FALSE: { icon: ToggleLeft, hint: 'Deux propositions fixes : Vrai ou Faux.' },
  ORDERING: { icon: ListOrdered, hint: 'L’apprenant remet les étapes dans le bon ordre.' },
};
const ATTEMPTS = Array.from({ length: MAX_QUESTION_ATTEMPTS }, (_, i) => i + 1);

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

/** The question and the answers are one line of text: it may wrap on screen, but never contains a line break. */
const singleLine = (value: string) => value.replace(/\s*\n+\s*/g, ' ');
const noEnter = (event: React.KeyboardEvent) => { if (event.key === 'Enter') event.preventDefault(); };

function Section({ title, hint, side, children }: { title: string; hint?: string; side?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-950 dark:text-slate-50">{title}</h3>
          {hint && <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>
        {side}
      </div>
      {children}
    </section>
  );
}

/** A real switch (role + state), larger than a styled checkbox, with its label and what it changes next to it. */
function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <span id={id} className="block text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</span>
        <p className={hintLgClass}>{hint}</p>
      </div>
      <button type="button" role="switch" aria-checked={checked} aria-labelledby={id} onClick={() => onChange(!checked)} className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none ${checked ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
        <span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

const iconButton = 'mt-1 grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:pointer-events-none disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 motion-reduce:transition-none';

/**
 * The most structured editor in the studio: the question, its answers, the correct answer(s), and — deliberately prominent, not an
 * afterthought — the feedback shown after answering (§13/§14: a course that only says "correct/incorrect" doesn't teach anything).
 * Presentation only: what is stored, the validation and the type changes are exactly what they were.
 */
export function QuestionEditor({ item, onChange: onChangeRaw, answerMissingError = false }: { item: QuestionItem; onChange: (item: QuestionItem) => void; /** True right after a save was refused because no option here is marked correct — see Studio.tsx's `trySave`. */ answerMissingError?: boolean }) {
  // On small screens the settings sit behind a toggle (open at once when one of them is already set); from `xl` they are always visible.
  const [settingsOpen, setSettingsOpen] = useState(Boolean(item.hint || item.points || item.maxAttempts || item.shuffle || item.required === false));
  // A comment per answer opens under its row; the ones that already have text start open.
  const [commentsOpen, setCommentsOpen] = useState<string[]>(() => Object.keys(item.optionFeedback ?? {}));
  const focusNext = useRef<string | null>(null);
  // Anything that throws authored text away (deleting an answer, a type change that drops answers or marks) can be taken back for a few seconds, with the question exactly as it was.
  const [undo, setUndo] = useState<{ label: string; action: string; item: QuestionItem } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 12_000);
    return () => clearTimeout(timer);
  }, [undo]);
  const [overviewOpen, setOverviewOpen] = useState(false);
  // An ordering question's right answer IS the order of its options: kept in step here, never authored apart.
  const onChange = (next: QuestionItem) => onChangeRaw(next.kind === 'ORDERING' ? { ...next, correctOptionIds: next.options.map((o) => o.id) } : next);
  const ordering = item.kind === 'ORDERING';
  const multiple = item.kind === 'MULTIPLE';
  const fixed = item.kind === 'TRUE_FALSE';

  // A freshly added answer takes the keyboard focus, so a list of answers is typed without reaching for the mouse.
  useEffect(() => {
    const id = focusNext.current;
    if (!id) return;
    focusNext.current = null;
    document.getElementById(`opt-${id}`)?.focus();
  }, [item.options]);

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
    if (multiple) {
      const ids = new Set(item.correctOptionIds);
      if (ids.has(optionId)) ids.delete(optionId); else ids.add(optionId);
      onChange({ ...item, correctOptionIds: [...ids] });
    } else {
      onChange({ ...item, correctOptionIds: [optionId] });
    }
  };

  const updateOptionText = (optionId: string, text: string) => onChange({ ...item, options: item.options.map((o) => (o.id === optionId ? { ...o, text } : o)) });
  const addOption = () => {
    if (item.options.length >= MAX_QUESTION_OPTIONS) return;
    const id = newItemId('opt');
    focusNext.current = id;
    onChange({ ...item, options: [...item.options, { id, text: '' }] });
  };
  const removeOption = (optionId: string) => {
    if (item.options.length <= MIN_QUESTION_OPTIONS) return;
    const gone = item.options.find((o) => o.id === optionId);
    if (gone?.text.trim() || item.correctOptionIds.includes(optionId)) setUndo({ label: ordering ? 'Étape supprimée.' : 'Réponse supprimée.', action: 'Annuler la suppression', item });
    onChange(canonical({ ...item, options: item.options.filter((o) => o.id !== optionId), correctOptionIds: item.correctOptionIds.filter((id) => id !== optionId) }));
  };
  const changeType = (kind: QuestionKind) => {
    const next = changeKind(item, kind);
    const text = (q: QuestionItem) => q.options.filter((o) => o.text.trim()).length;
    const comments = (q: QuestionItem) => Object.values(q.optionFeedback ?? {}).filter((t) => t.trim()).length;
    // Offered back only when the change really cost something the author wrote.
    if (text(next) < text(item) || (item.kind !== 'ORDERING' && next.correctOptionIds.length < item.correctOptionIds.length) || comments(next) < comments(item)) setUndo({ label: 'Type de question modifié : certaines réponses ou marques ont été retirées.', action: 'Annuler le changement', item });
    onChange(next);
  };
  const moveAnswer = (optionId: string, by: -1 | 1) => moveOption(optionId, by);
  const toggleComment = (optionId: string) => setCommentsOpen((list) => (list.includes(optionId) ? list.filter((id) => id !== optionId) : [...list, optionId]));

  const answersHint = ordering ? 'Écrivez-les dans le bon ordre : l’apprenant les verra mélangées.' : multiple ? 'Cochez chaque bonne réponse.' : fixed ? 'Choisissez la bonne réponse.' : 'Cochez la bonne réponse.';
  const nearLimit = (value: string, max: number) => value.length >= max * 0.8;
  const missing = requirements(item).filter((r) => !r.done).length;
  const settingsSummary = [`${item.points ?? 1} point${(item.points ?? 1) > 1 ? 's' : ''}`, `${item.maxAttempts ?? 1} essai${(item.maxAttempts ?? 1) > 1 ? 's' : ''}`, ...(item.hint ? ['indice'] : []), ...(item.shuffle ? ['mélange'] : []), ...(item.required === false ? ['facultative'] : [])].join(' · ');

  return (
    <div className="mx-auto grid max-w-[1360px] grid-cols-[minmax(0,1fr)] gap-10 p-6 pb-28 sm:p-10 sm:pb-28 xl:grid-cols-[minmax(0,1fr)_25rem] xl:gap-12 xl:pb-10">
      <div className="min-w-0 space-y-10">
        <div className="@container">
          <div role="group" aria-label="Type de question" className="grid grid-cols-2 gap-2 @[34rem]:grid-cols-4">
            {QUESTION_KINDS.map((kind) => {
              const Icon = KIND_META[kind].icon;
              const active = item.kind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={active}
                  onClick={() => !active && changeType(kind)}
                  className={`flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 px-2.5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none sm:text-sm ${active ? 'border-violet-500 bg-violet-50 text-violet-800 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800'}`}
                >
                  <Icon size={16} aria-hidden className="shrink-0" />{QUESTION_KIND_LABEL[kind]}
                </button>
              );
            })}
          </div>
          <p className={hintLgClass}>{KIND_META[item.kind].hint}</p>
        </div>

        <div className="space-y-6">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="prompt" className={labelLgClass}>Question</label>
              {nearLimit(item.prompt, 200) && <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{item.prompt.length} / 200</span>}
            </div>
            <textarea id="prompt" rows={1} value={item.prompt} onChange={(e) => onChange({ ...item, prompt: singleLine(e.target.value) })} onKeyDown={noEnter} maxLength={200} placeholder="Ex. Que faites-vous face à ce message ?" className={`mt-2 resize-none overflow-hidden [field-sizing:content] ${fieldLgClass} text-lg font-semibold leading-7`} />
            <p className={hintLgClass}>Posez une seule question, de préférence comme une situation concrète.</p>
          </div>
          <div>
            <label htmlFor="description" className={labelLgClass}>Situation ou précisions <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></label>
            <textarea id="description" value={item.description} onChange={(e) => onChange({ ...item, description: e.target.value })} maxLength={2000} rows={3} placeholder="Ex. Vous recevez un e-mail de votre directeur qui demande un virement urgent." className={`mt-2 ${fieldLgClass}`} />
            <p className={hintLgClass}>Affichée sous la question : utile pour poser une mise en situation.</p>
          </div>
        </div>

        <div className={showAnswerError ? 'rounded-2xl outline outline-2 outline-offset-[14px] outline-rose-300 dark:outline-rose-700' : ''}>
          <Section
            title="Réponses"
            hint={answersHint}
            side={<span className="shrink-0 pb-0.5 text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">{item.options.length} / {MAX_QUESTION_OPTIONS}</span>}
          >
            {undo && (
              <div role="status" className="lx-rise flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm text-white dark:bg-slate-700">
                <span>{undo.label}</span>
                <button type="button" onClick={() => { onChangeRaw(undo.item); setUndo(null); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-semibold text-violet-200 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-violet-300"><Undo2 size={15} aria-hidden />{undo.action}</button>
              </div>
            )}
            <ul className="space-y-2.5">
              {item.options.map((option, position) => {
                const correct = item.correctOptionIds.includes(option.id);
                const commentOpen = commentsOpen.includes(option.id);
                const comment = item.optionFeedback?.[option.id] ?? '';
                return (
                  <li key={option.id} className={`lx-rise relative rounded-xl border-2 focus-within:z-20 transition-colors focus-within:border-violet-400 motion-reduce:transition-none ${correct && !ordering ? 'border-emerald-500 bg-emerald-50/60 dark:border-emerald-500/70 dark:bg-emerald-500/10' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}>
                    <div className="flex items-start gap-1.5 py-1.5 pl-3 pr-1.5 sm:gap-2">
                      {ordering ? (
                        <span aria-hidden className="mt-2 grid size-7 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold tabular-nums text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">{position + 1}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleCorrect(option.id)}
                          aria-pressed={correct}
                          aria-label={correct ? 'Bonne réponse' : 'Marquer comme bonne réponse'}
                          // The drawn mark is 28 px; the touch target around it is 40.
                          className="group/mark -ml-1.5 grid size-10 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                        >
                          <span aria-hidden className={`grid size-7 place-items-center border-2 transition-colors motion-reduce:transition-none ${multiple ? 'rounded-md' : 'rounded-full'} ${correct ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 text-transparent group-hover/mark:border-emerald-500 group-hover/mark:text-emerald-500/50 dark:border-slate-600'}`}><Check size={15} strokeWidth={3} /></span>
                        </button>
                      )}
                      <textarea
                        id={`opt-${option.id}`}
                        rows={1}
                        value={option.text}
                        onChange={(e) => updateOptionText(option.id, singleLine(e.target.value))}
                        onKeyDown={noEnter}
                        disabled={fixed}
                        maxLength={200}
                        aria-label={ordering ? `Étape ${position + 1}` : `Réponse ${position + 1}`}
                        placeholder={ordering ? `Étape ${position + 1}` : `Réponse ${position + 1}`}
                        className="min-w-0 flex-1 resize-none overflow-hidden bg-transparent px-1 py-2.5 text-[15px] leading-6 text-slate-900 outline-none [field-sizing:content] placeholder:text-slate-400 disabled:text-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:text-slate-300"
                      />
                      {correct && !ordering && <span className="mt-3.5 hidden shrink-0 items-center gap-1 pr-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 sm:flex"><CheckCircle2 size={14} aria-hidden />Bonne réponse</span>}
                      <button type="button" onClick={() => toggleComment(option.id)} aria-expanded={commentOpen} aria-label={`Commentaire sur ${ordering ? 'l’étape' : 'la réponse'} ${position + 1}`} title="Commentaire sur cette réponse" className={`${iconButton} relative ${commentOpen ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : ''}`}>
                        <MessageSquarePlus size={16} aria-hidden />
                        {comment.trim() && !commentOpen && <span aria-hidden className="absolute right-1.5 top-1.5 size-2 rounded-full bg-violet-600" />}
                      </button>
                      {ordering ? (
                        <>
                          <button type="button" onClick={() => moveOption(option.id, -1)} disabled={position === 0} aria-label={`Monter l’étape ${position + 1}`} className={iconButton}><ArrowUp size={16} aria-hidden /></button>
                          <button type="button" onClick={() => moveOption(option.id, 1)} disabled={position === item.options.length - 1} aria-label={`Descendre l’étape ${position + 1}`} className={iconButton}><ArrowDown size={16} aria-hidden /></button>
                          <button type="button" onClick={() => removeOption(option.id)} disabled={item.options.length <= MIN_QUESTION_OPTIONS} aria-label={`Supprimer l’étape ${position + 1}`} className={`${iconButton} hover:!bg-rose-50 hover:!text-rose-600 dark:hover:!bg-rose-500/15 dark:hover:!text-rose-400`}><Trash2 size={16} aria-hidden /></button>
                        </>
                      ) : !fixed && (
                        <ActionMenu
                          label={`Actions de la réponse ${position + 1}`}
                          buttonClassName="mt-1"
                          items={[
                            { label: 'Monter', icon: ArrowUp, onSelect: () => moveAnswer(option.id, -1), disabled: position === 0 },
                            { label: 'Descendre', icon: ArrowDown, onSelect: () => moveAnswer(option.id, 1), disabled: position === item.options.length - 1 },
                            { label: item.options.length <= MIN_QUESTION_OPTIONS ? `Supprimer (minimum ${MIN_QUESTION_OPTIONS} réponses)` : 'Supprimer', icon: Trash2, onSelect: () => removeOption(option.id), danger: true, disabled: item.options.length <= MIN_QUESTION_OPTIONS },
                          ]}
                        />
                      )}
                    </div>
                    {commentOpen && (
                      <div className="lx-rise border-t border-slate-200/70 px-3 pb-3 pt-2.5 dark:border-slate-700/70">
                        <label htmlFor={`fb-${option.id}`} className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Commentaire affiché après la réponse <span className="font-normal">(facultatif)</span></label>
                        <input id={`fb-${option.id}`} value={comment} onChange={(e) => set({ optionFeedback: { ...item.optionFeedback, [option.id]: e.target.value } })} maxLength={MAX_OPTION_FEEDBACK_LENGTH} placeholder="Pourquoi cette proposition est juste, ou tentante…" className={`mt-1.5 ${fieldLgClass} py-2 text-sm`} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {!fixed && item.options.length < MAX_QUESTION_OPTIONS && (
              <button type="button" onClick={addOption} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 outline-none transition-colors hover:border-violet-400 hover:bg-violet-50/50 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-600 dark:text-slate-400 dark:hover:border-violet-500 dark:hover:bg-violet-500/10 dark:hover:text-violet-300 motion-reduce:transition-none">
                <Plus size={16} aria-hidden />{ordering ? 'Ajouter une étape' : 'Ajouter une réponse'}
              </button>
            )}

            {missingAnswer && (
              <p className={showAnswerError ? 'mt-1.5 text-[13px] font-semibold leading-5 text-rose-700 dark:text-rose-400' : hintLgClass} role={showAnswerError ? 'alert' : undefined}>{showAnswerError ? 'Aucune bonne réponse n’est cochée : la question ne pourra pas être publiée.' : 'Cliquez sur le cercle d’une réponse pour la définir comme bonne réponse.'}</p>
            )}
          </Section>
        </div>

        <Section title="Explication pédagogique" hint="Ce que l’apprenant lit juste après avoir répondu : c’est ici qu’il apprend. Dites pourquoi, pas seulement quoi.">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="explanationCorrect" className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800 dark:text-emerald-400"><CheckCircle2 size={15} aria-hidden />Si la personne répond bien</label>
              <textarea id="explanationCorrect" value={item.explanationCorrect} onChange={(e) => onChange({ ...item, explanationCorrect: e.target.value })} maxLength={2000} rows={4} placeholder="Pourquoi c’est la bonne réponse…" className={`mt-2 ${fieldLgClass}`} />
            </div>
            <div>
              <label htmlFor="explanationIncorrect" className="flex items-center gap-1.5 text-sm font-semibold text-rose-800 dark:text-rose-400"><XCircle size={15} aria-hidden />Si la personne se trompe</label>
              <textarea id="explanationIncorrect" value={item.explanationIncorrect} onChange={(e) => onChange({ ...item, explanationIncorrect: e.target.value })} maxLength={2000} rows={4} placeholder="Ce qu’il fallait retenir…" className={`mt-2 ${fieldLgClass}`} />
            </div>
          </div>
        </Section>
      </div>

      <div className="min-w-0 space-y-5 xl:sticky xl:top-28 xl:max-h-[calc(100vh-8.5rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
        <div className="hidden space-y-5 xl:block">
          <QuestionChecklist item={item} refused={showAnswerError} />
          <QuestionPreview item={item} />
        </div>
        <button type="button" onClick={() => setSettingsOpen((v) => !v)} aria-expanded={settingsOpen} aria-controls="question-settings" className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 text-left text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ">
          <span className="flex min-w-0 flex-col"><span className="flex items-center gap-2"><SlidersHorizontal size={16} aria-hidden />Réglages de la question</span><span className="mt-0.5 truncate pl-6 text-xs font-normal text-slate-500 dark:text-slate-400">{settingsSummary}</span></span>
          <ChevronDown size={16} aria-hidden className={`text-slate-500 transition-transform motion-reduce:transition-none ${settingsOpen ? 'rotate-180' : ''}`} />
        </button>
        <aside id="question-settings" aria-label="Réglages de la question" className={`${settingsOpen ? 'block' : 'hidden'} mt-3 space-y-7 rounded-2xl bg-slate-50 p-6 dark:bg-slate-800/50`}>
          <div>
            <label htmlFor={`points-${item.id}`} className={labelLgClass}>Points</label>
            <input id={`points-${item.id}`} type="number" min={1} max={MAX_QUESTION_POINTS} value={item.points ?? 1} onChange={(e) => { const n = Math.round(Number(e.target.value)); set({ points: Number.isFinite(n) ? Math.min(MAX_QUESTION_POINTS, Math.max(1, n)) : 1 }); }} className={`mt-2 max-w-24 ${fieldLgClass}`} />
            <p className={hintLgClass}>Poids de la question dans la note finale (1 par défaut).</p>
          </div>

          <div>
            <span id={`attempts-${item.id}`} className={labelLgClass}>Nombre d’essais</span>
            <div role="group" aria-labelledby={`attempts-${item.id}`} className="mt-2 inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-700/60">
              {ATTEMPTS.map((n) => {
                const active = (item.maxAttempts ?? 1) === n;
                return <button key={n} type="button" aria-pressed={active} onClick={() => set({ maxAttempts: n })} className={`min-h-9 min-w-11 rounded-lg px-3 text-sm font-semibold tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${active ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`}>{n}</button>;
              })}
            </div>
            <p className={hintLgClass}>1 par défaut. Avec plusieurs essais, une mauvaise réponse n’est pas corrigée tout de suite.</p>
          </div>

          <div>
            <label htmlFor={`hint-${item.id}`} className={labelLgClass}>Indice <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></label>
            <input id={`hint-${item.id}`} value={item.hint ?? ''} onChange={(e) => set({ hint: e.target.value })} maxLength={MAX_HINT_LENGTH} placeholder="Ex. Regardez le domaine." className={`mt-2 ${fieldLgClass}`} />
            <p className={hintLgClass}>L’apprenant le demande avant de répondre. Ne donnez pas la réponse.</p>
          </div>

          <div className="space-y-5 border-t border-slate-200 pt-6 dark:border-slate-700">
            {!fixed && !ordering && <Switch checked={Boolean(item.shuffle)} onChange={(value) => set({ shuffle: value })} label="Mélanger les réponses" hint="L’ordre change d’un apprenant à l’autre, et d’une tentative à l’autre." />}
            <Switch checked={item.required !== false} onChange={(value) => set({ required: value })} label="Question obligatoire" hint="Désactivée, l’apprenant peut continuer sans répondre (la question rapporte alors 0 point)." />
          </div>
        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur xl:hidden dark:border-slate-700 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 pr-14 sm:pr-0">
          <p className="min-w-0 text-sm font-medium text-slate-700 dark:text-slate-300" role="status">{missing === 0 ? <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={16} aria-hidden />Question prête</span> : `${missing} point${missing > 1 ? 's' : ''} à compléter`}</p>
          <button type="button" onClick={() => setOverviewOpen(true)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white outline-none hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2"><Eye size={16} aria-hidden />Aperçu et contrôle</button>
        </div>
      </div>
      <Modal open={overviewOpen} onClose={() => setOverviewOpen(false)} title="Aperçu et contrôle" description="La question telle que la verra l’apprenant, et ce qu’il reste à compléter." width="lg">
        <div className="space-y-5"><QuestionChecklist item={item} refused={showAnswerError} /><QuestionPreview item={item} /></div>
      </Modal>
    </div>
  );
}
