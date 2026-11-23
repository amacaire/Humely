"use client";

import { AlertTriangle, ListChecks, Shield, Sparkles, Square, CheckSquare, Trophy } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { CourseItem, QuestionItem } from '../../lib/course-content';
import type { Correction, PlayerQuestion } from '../../lib/course-learning';
import { orderingStart } from '../../lib/course-flow';
import { previewAnswer, type StoredAnswer } from '../../lib/question-grading';
import { LearnerQuestion } from '../course-player/LearnerQuestion';
import { EmailHotspotView } from './EmailHotspotView';
import { InboxInvestigationView } from './InboxInvestigationView';
import { MatchingGameView } from './matching-game/MatchingGameView';
import { DocumentView } from './DocumentView';
import { AssociationView } from './AssociationView';
import { EngagementView } from './EngagementView';
import { VideoView } from './VideoView';
import { PasswordSimulatorView } from './password-simulator/PasswordSimulatorView';
import { ScenarioView } from './ScenarioView';
import { sanitizeRichTextForDisplay } from '../../lib/sanitize-rich-text';
import { CALLOUT_STYLES } from './callout-styles';

// The read-only render of one course item — the SAME component the studio's Preview uses and the real learner player
// reuses (§33: never two renderers that can drift apart). Question is genuinely interactive here (select, submit, see the real
// feedback text) because that IS what "preview the interactions" (§83) means; nothing here is persisted anywhere.

/** A small colored label above a non-slide item, naming what kind of content this is — the same visual language a
 * learner will recognize across every course, so a security tip always looks like a security tip. */
export function Kicker({ icon: Icon, label, className }: { icon: React.ElementType; label: string; className: string }) {
  // The caller passes a pill palette ("bg-sky-50 text-sky-700"); the label is plain coloured text now, so only its text colour is kept.
  const colour = className.split(' ').filter((c) => c.startsWith('text-') || c.startsWith('dark:text-')).join(' ');
  return (
    <span className={`mb-3 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] ${colour}`}>
      <Icon size={15} aria-hidden />
      {label}
    </span>
  );
}

// The typography of a slide's rich text, in one place. In the player it is an editorial page: a comfortable body size, short paragraphs, headings that open space, numbered
// steps for an ordered list, a violet marker for a bulleted one. Compact (studio dialog) it keeps the smaller type.
const SLIDE_TEXT = 'max-w-none text-slate-700 dark:text-slate-300 [&_a]:text-violet-700 [&_a]:underline dark:[&_a]:text-violet-300 [&_strong]:font-semibold [&_strong]:text-slate-950 dark:[&_strong]:text-slate-50 [&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_li]:my-1.5 [&_li]:marker:text-violet-500 [&_ul]:list-disc [&_ul]:pl-6 [&_blockquote:not([data-callout])]:my-5 [&_blockquote:not([data-callout])]:border-l-[3px] [&_blockquote:not([data-callout])]:border-slate-300 [&_blockquote:not([data-callout])]:pl-5 [&_blockquote:not([data-callout])]:italic [&_blockquote:not([data-callout])]:text-slate-600 dark:[&_blockquote:not([data-callout])]:border-slate-600 dark:[&_blockquote:not([data-callout])]:text-slate-400 [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-slate-950 dark:[&_h2]:text-slate-50 [&_h3]:font-semibold [&_h3]:tracking-tight [&_h3]:text-slate-900 dark:[&_h3]:text-slate-100';
const SLIDE_TEXT_PLAYER = 'text-[1.0625rem] leading-[1.75] sm:text-[1.1875rem] sm:leading-[1.8] [&_p]:my-4 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-xl [&_ol]:my-6 [&_ol]:list-none [&_ol]:pl-0 [&_ol]:[counter-reset:step] [&_ol>li]:relative [&_ol>li]:my-4 [&_ol>li]:min-h-8 [&_ol>li]:pl-12 [&_ol>li]:[counter-increment:step] [&_ol>li]:before:absolute [&_ol>li]:before:left-0 [&_ol>li]:before:top-0.5 [&_ol>li]:before:flex [&_ol>li]:before:size-8 [&_ol>li]:before:items-center [&_ol>li]:before:justify-center [&_ol>li]:before:rounded-full [&_ol>li]:before:bg-violet-100 [&_ol>li]:before:text-sm [&_ol>li]:before:font-semibold [&_ol>li]:before:text-violet-800 [&_ol>li]:before:content-[counter(step)] dark:[&_ol>li]:before:bg-violet-500/20 dark:[&_ol>li]:before:text-violet-200';
const SLIDE_TEXT_COMPACT = 'text-[15px] leading-7 [&_p]:my-3 [&_h2]:text-xl [&_h3]:mt-5 [&_h3]:text-base [&_ol]:list-decimal [&_ol]:pl-6';

function SlideView({ item, player }: { item: Extract<CourseItem, { type: 'SLIDE' }>; player: boolean }) {
  // Defense in depth for the studio's OWN preview only — see sanitize-rich-text.ts. Anything another viewer ever loads
  // already went through the server's sanitizer (api/src/training/rich-text.ts) before being stored.
  const safeContent = useMemo(() => sanitizeRichTextForDisplay(item.content), [item.content]);
  return (
    <div className={player ? 'space-y-7' : 'space-y-4'}>
      <h2 className={`font-semibold tracking-tight text-slate-950 dark:text-slate-50 ${player ? 'text-[2rem] leading-[1.15] sm:text-[2.5rem]' : 'text-2xl'}`}>{item.title || 'Sans titre'}</h2>
      {safeContent.trim() ? (
        <div className={`${SLIDE_TEXT} ${player ? SLIDE_TEXT_PLAYER : SLIDE_TEXT_COMPACT} ${CALLOUT_STYLES}`} dangerouslySetInnerHTML={{ __html: safeContent }} />
      ) : (
        <p className="text-[15px] leading-7 text-slate-500 dark:text-slate-400">Aucun contenu.</p>
      )}
    </div>
  );
}

/** The studio's preview of a question IS the learner's component, graded locally by the same rules as the server (lib/question-grading.ts):
 * several tries, hints, per-option comments and shuffled options behave exactly as in a real course, and nothing is sent anywhere. */
function PreviewQuestion({ item, onAnswered }: { item: QuestionItem; onAnswered?: () => void }) {
  const previous = useRef<StoredAnswer | undefined>(undefined);
  // Same shape a learner receives: no right answer, no explanation, no per-option comment in the question itself.
  const question = useMemo<PlayerQuestion>(() => {
    const { correctOptionIds: _c, explanationCorrect: _ec, explanationIncorrect: _ei, optionFeedback: _of, ...rest } = item;
    void _c; void _ec; void _ei; void _of;
    // An ordering question's options are stored in the right order: the learner receives them shuffled, so the preview does the same.
    return item.kind === 'ORDERING' ? { ...rest, options: orderingStart(item.options, item.id) } : rest;
  }, [item]);
  const onAnswer = async (optionIds: string[]): Promise<Correction> => {
    const { entry, correction } = previewAnswer(item, previous.current, optionIds);
    previous.current = entry;
    if (correction.final) onAnswered?.();
    return correction;
  };
  return <LearnerQuestion question={question} onAnswer={onAnswer} seed="preview" />;
}

function ChecklistView({ title, items, player }: { title: string; items: string[]; player: boolean }) {
  const lines = items.filter(Boolean);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const toggle = (i: number) => setChecked((s) => { const next = new Set(s); if (next.has(i)) next.delete(i); else next.add(i); return next; });
  const all = lines.length > 0 && checked.size === lines.length;
  return (
    <div>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-300"><ListChecks size={15} aria-hidden />À faire</p>
      <h2 className={`mt-3 font-semibold tracking-tight text-slate-950 dark:text-slate-50 ${player ? 'text-[2rem] leading-[1.15] sm:text-[2.5rem]' : 'text-xl'}`}>{title || 'Checklist'}</h2>
      {lines.length > 0 && (
        <div className="mt-5 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <span aria-hidden className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><span className="block h-full rounded-full bg-teal-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(checked.size / lines.length) * 100}%` }} /></span>
          <span role="status" className="tabular-nums">{all ? 'Tout est coché' : `${checked.size} sur ${lines.length} coché${checked.size > 1 ? 's' : ''}`}</span>
        </div>
      )}
      <ul className={`mt-5 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800`}>
        {lines.map((line, i) => {
          const done = checked.has(i);
          return (
            <li key={i}>
              <button type="button" onClick={() => toggle(i)} aria-pressed={done} className={`flex min-h-14 w-full items-start gap-4 px-1 py-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 motion-reduce:transition-none ${player ? 'text-lg leading-7' : 'text-sm'} ${done ? 'text-slate-500 dark:text-slate-500' : 'text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900'}`}>
                {done ? <CheckSquare size={24} className="mt-0.5 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden /> : <Square size={24} className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden />}
                <span className={done ? 'line-through decoration-slate-400/70' : ''}>{line}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type FactTone = { rule: string; eyebrow: string };

const KEY_POINT_TONE: FactTone = { rule: 'border-violet-600 dark:border-violet-400', eyebrow: 'text-violet-700 dark:text-violet-300' };
const WARNING_TONE: FactTone = { rule: 'border-rose-600 dark:border-rose-400', eyebrow: 'text-rose-700 dark:text-rose-300' };
const SECURITY_TIP_TONE: FactTone = { rule: 'border-amber-500 dark:border-amber-400', eyebrow: 'text-amber-800 dark:text-amber-300' };

/** A one-idea content (KEY_POINT, SECURITY_TIP): a short principle stated as a maxim, with its concrete application underneath. No box, no decoration: a coloured rule in the margin
 * and a larger type carry the pause. Shared by the three tones; only the colour of the rule and of the label differs, and the label says the kind in words. */
function FactCardView({ item, player, tone, icon: Icon, eyebrowLabel, fallbackTitle }: { item: { title: string; body: string }; player: boolean; tone: FactTone; icon: React.ElementType; eyebrowLabel: string; fallbackTitle: string }) {
  return (
    <section className={`border-l-[3px] ${tone.rule} ${player ? 'py-1 pl-6 sm:pl-8' : 'py-0.5 pl-5'}`}>
      <p className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] ${tone.eyebrow}`}><Icon size={15} aria-hidden />{eyebrowLabel}</p>
      <p className={`mt-4 font-semibold tracking-tight text-slate-950 dark:text-slate-50 ${player ? 'text-[1.75rem] leading-[1.25] sm:text-4xl sm:leading-[1.2]' : 'text-xl leading-snug'}`}>{item.title || fallbackTitle}</p>
      {item.body && <p className={`mt-5 whitespace-pre-wrap text-slate-600 dark:text-slate-400 ${player ? 'text-lg leading-8 sm:text-xl sm:leading-9' : 'text-sm leading-7'}`}>{item.body}</p>}
    </section>
  );
}

/** The course's closing screen: a handful of points a learner should carry out the door. No panel, no tint — it sits directly on the page like every other content; what
 * carries the weight is the numbered spine and the room each point gets to stand on its own line. */
function SummaryView({ item, player }: { item: { title: string; points: string[] }; player: boolean }) {
  const points = item.points.filter(Boolean);
  return (
    <div>
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-violet-700 dark:text-violet-300"><Trophy size={15} aria-hidden />Récapitulatif</p>
      <h2 className={`mt-3 font-semibold leading-[1.15] tracking-tight text-slate-950 dark:text-slate-50 ${player ? 'text-[2rem] sm:text-[2.5rem]' : 'text-2xl'}`}>{item.title || 'Ce qu’il faut retenir'}</h2>

      {points.length > 0 && (
        <div className="relative mt-9">
          <span aria-hidden className="absolute bottom-4 left-[17px] top-4 w-px bg-violet-200 dark:bg-violet-500/30" />
          <ol className="relative space-y-7">
            {points.map((line, i) => (
              <li key={i} className="flex items-start gap-5">
                <span aria-hidden className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-sm font-semibold text-white ring-4 ring-white dark:bg-violet-500 dark:ring-slate-950">{i + 1}</span>
                <p className={`flex-1 pt-1 text-slate-800 dark:text-slate-200 ${player ? 'text-lg leading-8 sm:text-xl sm:leading-8' : 'text-[15px] leading-7'}`}>{line}</p>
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
 * confirming an ENGAGEMENT (`onAcknowledge` records it on the server in the real course; none in the studio's preview), correctly solving an INBOX_INVESTIGATION, or reaching a SCENARIO's successful outcome (see their own `onSolved`). Every other item type ignores it;
 * nothing here persists anything, the caller (CoursePreview / the real learner player) decides what "done" unlocks.
 */
export function CourseItemView({ item, player = false, onItemCompleted, onAcknowledge, acknowledged = false }: { item: CourseItem; player?: boolean; onItemCompleted?: () => void; onAcknowledge?: (itemId: string) => Promise<void>; acknowledged?: boolean }) {
  switch (item.type) {
    case 'SLIDE':
      return <SlideView item={item} player={player} />;
    case 'QUESTION':
      return <PreviewQuestion item={item} onAnswered={onItemCompleted} />;
    case 'KEY_POINT':
      return item.tone === 'warning'
        ? <FactCardView item={item} player={player} tone={WARNING_TONE} icon={AlertTriangle} eyebrowLabel="Point d’attention" fallbackTitle="Attention" />
        : <FactCardView item={item} player={player} tone={KEY_POINT_TONE} icon={Sparkles} eyebrowLabel="Point à retenir" fallbackTitle="À retenir" />;
    case 'SECURITY_TIP':
      return <FactCardView item={item} player={player} tone={SECURITY_TIP_TONE} icon={Shield} eyebrowLabel="Conseil sécurité" fallbackTitle="Conseil sécurité" />;
    case 'CHECKLIST':
      return <ChecklistView title={item.title} items={item.items} player={player} />;
    case 'EMAIL_HOTSPOT':
      return <EmailHotspotView item={item} immersive={player} />;
    case 'INBOX_INVESTIGATION':
      return <InboxInvestigationView item={item} onSolved={onItemCompleted} immersive={player} />;
    case 'SCENARIO':
      return <ScenarioView item={item} onSolved={onItemCompleted} player={player} />;
    case 'MATCHING_GAME':
      return <MatchingGameView item={item} onSolved={onItemCompleted} />;
    case 'ASSOCIATION':
      return <AssociationView item={item} onSolved={onItemCompleted} player={player} />;
    case 'PASSWORD_SIMULATOR':
      return <PasswordSimulatorView item={item} />;
    case 'DOCUMENT':
      return <DocumentView item={item} player={player} />;
    case 'VIDEO':
      return <VideoView item={item} player={player} onWatched={onItemCompleted} />;
    case 'ENGAGEMENT':
      return <EngagementView item={item} player={player} confirmed={acknowledged} onConfirm={onAcknowledge ? () => onAcknowledge(item.id) : undefined} onConfirmed={onItemCompleted} />;
    case 'SUMMARY':
      return <SummaryView item={item} player={player} />;
  }
}
