// How a learner moves through a course, as pure functions shared by the real player and the studio's preview (so the two can never
// disagree about what unlocks "Suivant", what the table of contents shows, or in which order the options of a question appear).

import type { CourseSettings } from './course-content';
import { effectiveSettings } from './course-content';

type Item = { id: string; type: string; required?: boolean; mustWatch?: boolean };

/** Whether this content must be completed before the learner may go on. Every interactive exercise does, as it always has; a question does
 * unless its author marked it optional. A slide or a tip never does (a slide may have its own minimum reading time, handled apart). */
export function completionRequired(item: Item): boolean {
  if (item.type === 'QUESTION') return item.required !== false;
  if (item.type === 'VIDEO') return item.mustWatch === true;
  return item.type === 'INBOX_INVESTIGATION' || item.type === 'SCENARIO' || item.type === 'MATCHING_GAME' || item.type === 'ASSOCIATION' || item.type === 'ENGAGEMENT';
}

export type TocEntry = { index: number; id: string; type: string; required: boolean; done: boolean };

/** The table of contents of a course in free navigation: every content, with whether it still has to be done. */
export function tocEntries(items: Item[], isDone: (item: Item) => boolean): TocEntry[] {
  return items.map((item, index) => ({ index, id: item.id, type: item.type, required: completionRequired(item), done: isDone(item) }));
}

/** How many contents still stand between the learner and the end of the course (required and not done). */
export function remainingRequired(items: Item[], isDone: (item: Item) => boolean): number {
  return items.filter((item) => completionRequired(item) && !isDone(item)).length;
}

export type Navigation = { free: boolean; canGoBack: boolean };
export function navigationOf(settings: CourseSettings | undefined): Navigation {
  const s = effectiveSettings({ settings });
  // In free navigation the learner reaches any content from the table of contents: a "back" button is then always available.
  return { free: s.navigation === 'free', canGoBack: s.navigation === 'free' || s.allowBack };
}

/** Whether "Suivant" is blocked on the current content. Linear: until it is done. Free: never (the end of the course is what is gated). */
export function nextBlocked(item: Item | undefined, done: boolean, timeLocked: boolean, free: boolean): boolean {
  if (!item) return true;
  if (timeLocked) return true;
  return !free && completionRequired(item) && !done;
}

/** The options of an ordering question as a learner first sees them: shuffled by a fixed seed and never in the stored (right) order. The real
 * course receives them like this from the server (api/src/training/course-scoring.ts's orderingStart); the studio's preview does it here. */
export function orderingStart<T extends { id: string }>(options: readonly T[], seed: string): T[] {
  const out = shuffledBySeed(options, seed);
  if (out.length > 1 && out.every((o, i) => o.id === options[i].id)) out.push(out.shift() as T);
  return out;
}

// --- a stable shuffle -----------------------------------------------------------------------------------------------------------

function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return h >>> 0;
}

/** The items in a pseudo-random order that depends only on `seed`: the same learner sees the same order at every render and on a reload
 * (never reshuffled under their cursor), while another seed (another attempt, another question) gives another order. */
export function shuffledBySeed<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  let state = hashSeed(seed);
  const next = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** Why "Suivant" is disabled on this content, in the learner's words (shown as the button's tooltip). */
export function blockedReason(item: { type: string } | undefined, timeLocked: boolean): string | undefined {
  if (timeLocked) return 'Patientez encore un peu avant de continuer';
  switch (item?.type) {
    case 'QUESTION': return 'Répondez à la question pour continuer';
    case 'INBOX_INVESTIGATION': return 'Terminez l’enquête pour continuer';
    case 'SCENARIO': return 'Menez le scénario à son terme pour continuer';
    case 'MATCHING_GAME': case 'ASSOCIATION': return 'Terminez l’exercice pour continuer';
    case 'VIDEO': return 'Regardez la vidéo jusqu’au bout pour continuer';
    case 'ENGAGEMENT': return 'Confirmez avoir pris connaissance pour continuer';
    default: return undefined;
  }
}

// --- how the player lays a content out ---------------------------------------------------------------------------------------------

export type PlayerWidth = 'reading' | 'wide';

/** The width a content is given in the player: text and questions are read in a narrow column (about 65 characters a line); interactive exercises, media and the
 * mailbox need room, so they keep the wide one. */
export function playerWidthOf(item: { type: string } | undefined): PlayerWidth {
  switch (item?.type) {
    case 'SLIDE': case 'KEY_POINT': case 'SECURITY_TIP': case 'CHECKLIST': case 'SUMMARY': case 'QUESTION': case 'ENGAGEMENT': return 'reading';
    default: return 'wide';
  }
}

/** What the page knows about the element holding the focus when an arrow key is pressed. */
export type KeyTarget = { tag: string; editable: boolean; /** inside a radio group, a group of options, a listbox, a slider… — where the arrows already mean something. */ inChoiceGroup: boolean; inDialog: boolean };

/** Whether an arrow key should move through the course. Never while the arrows belong to something else: a text field, a choice among options (they move the choice),
 * a dialog, or a key combination (browser history, text selection…). */
export function arrowsMoveTheCourse(target: KeyTarget | null, modifiers: { metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
  if (modifiers.metaKey || modifiers.ctrlKey || modifiers.altKey || modifiers.shiftKey) return false;
  if (!target) return true;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tag.toUpperCase()) || target.editable) return false;
  return !target.inChoiceGroup && !target.inDialog;
}
