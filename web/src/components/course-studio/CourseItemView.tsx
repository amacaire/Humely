"use client";

import { CheckCircle2, ListChecks, Quote, Shield, Sparkles, Square, CheckSquare, Trophy, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CourseItem, QuestionItem } from '../../lib/course-content';
import { EmailHotspotView } from './EmailHotspotView';
import { InboxInvestigationView } from './InboxInvestigationView';
import { MatchingGameView } from './matching-game/MatchingGameView';
import { PasswordSimulatorView } from './password-simulator/PasswordSimulatorView';
import { ScenarioView } from './ScenarioView';
import { sanitizeRichTextForDisplay } from '../../lib/sanitize-rich-text';

// The read-only render of one course item — the SAME component the studio's Preview uses and the real learner player
// reuses (§33: never two renderers that can drift apart). Question is genuinely interactive here (select, submit, see the real
// feedback text) because that IS what "preview the interactions" (§83) means; nothing here is persisted anywhere.

/** A small colored label above a non-slide item, naming what kind of content this is — the same visual language a
 * learner will recognize across every course, so a security tip always looks like a security tip. */
export function Kicker({ icon: Icon, label, className }: { icon: React.ElementType; label: string; className: string }) {
  return (
    <span className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${className}`}>
      <Icon size={12} aria-hidden />
      {label}
    </span>
  );
}

function SlideView({ item, player }: { item: Extract<CourseItem, { type: 'SLIDE' }>; player: boolean }) {
  // Defense in depth for the studio's OWN preview only — see sanitize-rich-text.ts. Anything another viewer ever loads
  // already went through the server's sanitizer (api/src/training/rich-text.ts) before being stored.
  const safeContent = useMemo(() => sanitizeRichTextForDisplay(item.content), [item.content]);
  return (
    <div className="space-y-4">
      <div>
        <h2 className={`font-bold text-slate-950 dark:text-slate-100 ${player ? 'text-3xl leading-tight sm:text-4xl' : 'text-2xl'}`}>{item.title || 'Sans titre'}</h2>
        <span aria-hidden className="mt-3 block h-1 w-12 rounded-full bg-gradient-to-r from-violet-500 to-indigo-400" />
      </div>
      {safeContent.trim() ? (
        <div
          className={`max-w-none text-slate-600 dark:text-slate-400 ${player ? 'text-lg leading-8 text-slate-800 dark:text-slate-200' : 'text-[15px] leading-7'} [&_a]:text-violet-600 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-violet-200 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-slate-500 dark:text-slate-400 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-950 dark:text-slate-100 [&_h3]:mt-5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:tracking-tight [&_h3]:text-slate-900 dark:text-slate-100 [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-xl [&_li]:ml-4 [&_li]:my-1 [&_li]:marker:text-violet-400 [&_ol]:list-decimal [&_p]:my-3 [&_strong]:font-bold [&_strong]:text-slate-900 dark:text-slate-100 [&_ul]:list-disc`}
          dangerouslySetInnerHTML={{ __html: safeContent }}
        />
      ) : (
        <p className="text-[15px] leading-7 text-slate-400 dark:text-slate-500">Aucun contenu.</p>
      )}
    </div>
  );
}

function QuestionView({ item, player, onAnswered }: { item: QuestionItem; player: boolean; onAnswered?: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const toggle = (optionId: string) => {
    if (submitted) return;
    if (item.kind === 'MULTIPLE') setSelected((s) => (s.includes(optionId) ? s.filter((id) => id !== optionId) : [...s, optionId]));
    else setSelected([optionId]);
  };

  const isCorrect = submitted && [...selected].sort().join() === [...item.correctOptionIds].sort().join();

  return (
    <div className="space-y-4">
      <div>
        <Kicker icon={Sparkles} label="Question" className="bg-blue-50 text-blue-700" />
        <h2 className={`font-bold text-slate-950 dark:text-slate-100 ${player ? 'text-2xl leading-tight sm:text-3xl' : 'text-xl'}`}>{item.prompt || 'Question sans intitulé'}</h2>
        {item.description && <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{item.description}</p>}
      </div>

      <div role={item.kind === 'MULTIPLE' ? 'group' : 'radiogroup'} aria-label="Réponses" className="space-y-2">
        {item.options.map((option) => {
          const checked = selected.includes(option.id);
          const revealCorrect = submitted && item.correctOptionIds.includes(option.id);
          const revealWrong = submitted && checked && !item.correctOptionIds.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              role={item.kind === 'MULTIPLE' ? 'checkbox' : 'radio'}
              aria-checked={checked}
              onClick={() => toggle(option.id)}
              disabled={submitted}
              className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 ${revealCorrect ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : revealWrong ? 'border-rose-300 bg-rose-50 text-rose-800' : checked ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-slate-200 dark:border-slate-800 hover:border-violet-200 hover:bg-violet-50/30'}`}
            >
              <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-bold ${item.kind === 'MULTIPLE' ? 'rounded-md' : ''} ${checked || revealCorrect ? 'border-current' : 'border-slate-300 dark:border-slate-700'}`}>{revealCorrect ? <CheckCircle2 size={14} /> : revealWrong ? <XCircle size={14} /> : null}</span>
              <span className="flex-1">{option.text || '—'}</span>
            </button>
          );
        })}
      </div>

      {!submitted ? (
        <button type="button" onClick={() => { setSubmitted(true); onAnswered?.(); }} disabled={selected.length === 0} className="inline-flex min-h-10 items-center rounded-full bg-slate-950 px-5 text-sm font-semibold text-white transition-opacity disabled:opacity-40">Valider</button>
      ) : (
        <div className={`lx-rise flex items-start gap-2.5 rounded-2xl p-4 text-sm leading-6 ${isCorrect ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
          {isCorrect ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden /> : <XCircle size={18} className="mt-0.5 shrink-0" aria-hidden />}
          <div><p className="font-semibold">{isCorrect ? 'Bonne réponse' : 'Ce n’est pas la bonne réponse'}</p><p className="mt-0.5">{(isCorrect ? item.explanationCorrect : item.explanationIncorrect) || 'Aucune explication fournie.'}</p></div>
        </div>
      )}
    </div>
  );
}

function ChecklistView({ title, items }: { title: string; items: string[] }) {
  const lines = items.filter(Boolean);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const toggle = (i: number) => setChecked((s) => { const next = new Set(s); if (next.has(i)) next.delete(i); else next.add(i); return next; });
  return (
    <div>
      <Kicker icon={ListChecks} label="À faire" className="bg-teal-50 text-teal-700" />
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-950 dark:text-slate-100">{title || 'Checklist'}</h2>
        {lines.length > 0 && <span className="shrink-0 text-xs font-semibold text-slate-400 dark:text-slate-500">{checked.size}/{lines.length} cochés</span>}
      </div>
      <ul className="mt-3 space-y-1.5">
        {lines.map((line, i) => {
          const done = checked.has(i);
          return (
            <li key={i}>
              <button type="button" onClick={() => toggle(i)} aria-pressed={done} className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition-colors motion-reduce:transition-none ${done ? 'bg-teal-50/70 text-teal-900' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                {done ? <CheckSquare size={18} className="mt-0.5 shrink-0 text-teal-600" aria-hidden /> : <Square size={18} className="mt-0.5 shrink-0 text-slate-300 dark:text-slate-600" aria-hidden />}
                <span className={done ? 'line-through decoration-teal-400/70' : ''}>{line}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type FactTone = {
  bar: string;
  badgeBg: string;
  eyebrow: string;
  quoteColor: string;
  dividerBorder: string;
};

const KEY_POINT_TONE: FactTone = {
  bar: 'from-violet-500 to-indigo-500',
  badgeBg: 'bg-violet-600',
  eyebrow: 'text-violet-600 dark:text-violet-300',
  quoteColor: 'text-violet-100 dark:text-violet-500/10',
  dividerBorder: 'border-violet-100 dark:border-violet-500/15',
};

const SECURITY_TIP_TONE: FactTone = {
  bar: 'from-amber-500 to-orange-500',
  badgeBg: 'bg-amber-600',
  eyebrow: 'text-amber-600 dark:text-amber-300',
  quoteColor: 'text-amber-100 dark:text-amber-500/10',
  dividerBorder: 'border-amber-100 dark:border-amber-500/15',
};

/** A one-idea callout (KEY_POINT, SECURITY_TIP): a short principle, stated as a maxim, with its concrete
 * application underneath — an editorial "pull quote" card rather than a flat tinted box, so it reads as a
 * deliberate pause point in the course, not a decoration. Shared by both tones; only the palette differs. */
function FactCardView({ item, player, tone, icon: Icon, eyebrowLabel, fallbackTitle }: { item: { title: string; body: string }; player: boolean; tone: FactTone; icon: React.ElementType; eyebrowLabel: string; fallbackTitle: string }) {
  return (
    <div className={`relative overflow-hidden rounded-[28px] bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_22px_48px_-26px_rgba(15,23,42,0.22)]`}>
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b ${tone.bar}`} />
      <Quote aria-hidden size={player ? 128 : 96} strokeWidth={1} className={`pointer-events-none absolute -top-5 -right-4 ${tone.quoteColor}`} />
      <div className={`relative pl-8 sm:pl-11 ${player ? 'px-8 py-8 sm:px-12 sm:py-10' : 'px-6 py-6 sm:px-7'}`}>
        <div className="flex items-center gap-3">
          <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-sm ${tone.badgeBg}`}><Icon size={18} aria-hidden /></span>
          <span className={`text-[11px] font-bold uppercase tracking-[0.16em] ${tone.eyebrow}`}>{eyebrowLabel}</span>
        </div>
        <p className={`mt-5 font-bold leading-snug tracking-tight text-slate-950 dark:text-slate-100 ${player ? 'text-2xl sm:text-[28px]' : 'text-xl'}`}>
          {item.title || fallbackTitle}
        </p>
        {item.body && (
          <div className={`mt-5 border-t pt-4 ${tone.dividerBorder}`}>
            <p className={`text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500`}>Concrètement</p>
            <p className={`mt-1.5 whitespace-pre-wrap leading-7 text-slate-600 dark:text-slate-400 ${player ? 'text-base sm:text-[17px]' : 'text-sm'}`}>{item.body}</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** The course's closing payoff screen: a handful of points a learner should carry out the door, not one more list
 * among many. No panel, no tint — it sits directly on the page like every other item; what carries the weight is
 * the numbered spine and the room each point gets to stand on its own line. */
function SummaryView({ item, player }: { item: { title: string; points: string[] }; player: boolean }) {
  const points = item.points.filter(Boolean);
  return (
    <div>
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">
        <Trophy size={13} aria-hidden />Résumé
      </span>
      <h2 className={`mt-3 font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-100 ${player ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-[26px]'}`}>{item.title || 'Ce qu’il faut retenir'}</h2>

      {points.length > 0 && (
        <div className="relative mt-8">
          <span aria-hidden className="absolute left-[18px] top-2 bottom-2 w-px bg-violet-200 dark:bg-violet-500/25" />
          <ol className="relative space-y-6">
            {points.map((line, i) => (
              <li key={i} className="flex items-start gap-4">
                <span aria-hidden className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-sm font-bold text-white shadow-sm ring-4 ring-white dark:ring-slate-900">{i + 1}</span>
                <p className={`flex-1 pt-1.5 leading-7 text-slate-700 dark:text-slate-300 ${player ? 'text-base sm:text-[17px]' : 'text-[15px]'}`}>{line}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/**
 * `player` = the full-screen learner-style presentation (larger type); the default is the compact studio/modal one.
 * `onItemCompleted` fires once an item that can gate "Suivant" has been genuinely done — answering a QUESTION, or
 * correctly solving an INBOX_INVESTIGATION, or reaching a SCENARIO's successful outcome (see their own `onSolved`). Every other item type ignores it;
 * nothing here persists anything, the caller (CoursePreview / the real learner player) decides what "done" unlocks.
 */
export function CourseItemView({ item, player = false, onItemCompleted }: { item: CourseItem; player?: boolean; onItemCompleted?: () => void }) {
  switch (item.type) {
    case 'SLIDE':
      return <SlideView item={item} player={player} />;
    case 'QUESTION':
      return <QuestionView item={item} player={player} onAnswered={onItemCompleted} />;
    case 'KEY_POINT':
      return <FactCardView item={item} player={player} tone={KEY_POINT_TONE} icon={Sparkles} eyebrowLabel="Point clé" fallbackTitle="À retenir" />;
    case 'SECURITY_TIP':
      return <FactCardView item={item} player={player} tone={SECURITY_TIP_TONE} icon={Shield} eyebrowLabel="Conseil sécurité" fallbackTitle="Conseil sécurité" />;
    case 'CHECKLIST':
      return <ChecklistView title={item.title} items={item.items} />;
    case 'EMAIL_HOTSPOT':
      return <EmailHotspotView item={item} immersive={player} />;
    case 'INBOX_INVESTIGATION':
      return <InboxInvestigationView item={item} onSolved={onItemCompleted} immersive={player} />;
    case 'SCENARIO':
      return <ScenarioView item={item} onSolved={onItemCompleted} player={player} />;
    case 'MATCHING_GAME':
      return <MatchingGameView item={item} onSolved={onItemCompleted} />;
    case 'PASSWORD_SIMULATOR':
      return <PasswordSimulatorView item={item} />;
    case 'SUMMARY':
      return <SummaryView item={item} player={player} />;
  }
}
