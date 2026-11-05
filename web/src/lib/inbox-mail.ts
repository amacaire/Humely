import type { InboxEmail } from './course-content';

/**
 * The pure rules of the fake mailbox (components/course-studio/InboxInvestigationView.tsx): which folder an email appears in,
 * what a search matches, how a body is cut into paragraphs and signature. Nothing here ever looks at `isFraudulent` or
 * `explanation`: every cue the learner sees must be blind to the answer, and a test below holds that line.
 */

export type FolderId = 'inbox' | 'important' | 'sent' | 'drafts' | 'archive' | 'trash';
/** Where the learner has put an email. Absent = still where it arrived (the inbox). */
export type Placement = 'inbox' | 'archive' | 'trash';

export const placementOf = (placement: Readonly<Record<string, Placement>>, id: string): Placement => placement[id] ?? 'inbox';

/** The emails a folder shows. Sent and Drafts are always empty (the scenario has none); Important is the learner's own stars. */
export function emailsInFolder(emails: readonly InboxEmail[], folder: FolderId, placement: Readonly<Record<string, Placement>>, starred: ReadonlySet<string>): InboxEmail[] {
  switch (folder) {
    case 'inbox': return emails.filter((e) => placementOf(placement, e.id) === 'inbox');
    case 'important': return emails.filter((e) => starred.has(e.id) && placementOf(placement, e.id) !== 'trash');
    case 'archive': return emails.filter((e) => placementOf(placement, e.id) === 'archive');
    case 'trash': return emails.filter((e) => placementOf(placement, e.id) === 'trash');
    case 'sent':
    case 'drafts': return [];
  }
}

/** Lower case, accents removed: "Réunion" is found by "reunion", as in a real mailbox. */
const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Every word of the query must appear somewhere in the sender, the subject, the preview, the body or an attachment's name. */
export function matchesQuery(email: InboxEmail, query: string): boolean {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = fold([email.fromName, email.fromEmail, email.subject, email.preview, email.body, ...email.attachments.map((a) => a.name)].join(' \n '));
  return terms.every((t) => haystack.includes(t));
}

export function unreadCount(emails: readonly InboxEmail[], read: ReadonlySet<string>): number {
  return emails.filter((e) => !read.has(e.id)).length;
}

const CLOSING = /^(cordialement|bien cordialement|très cordialement|bien à vous|bien à toi|sincères salutations|salutations|bonne journée|bonne soirée|à bientôt|merci d’avance|merci d'avance|merci|regards|best regards|sincerely)\b/i;

/**
 * The body as paragraphs (separated by a blank line) and, when the last one looks like a sign-off, that block apart so it can be
 * set like a signature. Pure presentation: the text is never changed, and the same rule applies to every email.
 */
export function splitBody(body: string): { paragraphs: string[]; signature: string | null } {
  const paragraphs = body.split(/\n{2,}/).filter(Boolean);
  const last = paragraphs[paragraphs.length - 1];
  if (paragraphs.length < 2 || !last) return { paragraphs, signature: null };
  const lines = last.split('\n').filter(Boolean);
  const looksLikeSignature = CLOSING.test(lines[0].trim()) || (lines.length >= 3 && lines.length <= 6 && lines.every((l) => l.length <= 60));
  return looksLikeSignature ? { paragraphs: paragraphs.slice(0, -1), signature: last } : { paragraphs, signature: null };
}

export const AVATAR_COLOURS = [
  { bg: '#0f766e', fg: '#ffffff' },
  { bg: '#4f46e5', fg: '#ffffff' },
  { bg: '#c2410c', fg: '#ffffff' },
  { bg: '#be185d', fg: '#ffffff' },
  { bg: '#0369a1', fg: '#ffffff' },
  { bg: '#7e22ce', fg: '#ffffff' },
  { bg: '#4d7c0f', fg: '#ffffff' },
  { bg: '#b45309', fg: '#ffffff' },
] as const;

/** A sender's colour comes from a hash of the address — never from anything the scenario knows about the email. */
export function avatarColour(seed: string): (typeof AVATAR_COLOURS)[number] {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLOURS[hash % AVATAR_COLOURS.length];
}

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0].charAt(0);
  const second = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + second).toUpperCase();
}
