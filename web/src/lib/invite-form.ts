import type { BulkRun } from './portfolio-tools';
import type { OrgStatus } from './portfolio-view';

/**
 * What the "Inviter des collaborateurs" dialog knows before anything is sent: how typed or pasted text becomes a list of addresses, which of them the server will
 * refuse, how many invitations to expect, and how to read the server's own preview back. The server decides everything that matters (who is already a member, which client
 * refuses, what a role allows there); this only mirrors its cheap checks so that a mistake is shown where it is made, and never presents an estimate as a promise.
 */

/** The API takes at most this many addresses at a time (BulkInviteDto). */
export const MAX_ADDRESSES = 25;
/** addresses × clients is bounded as a whole (MAX_BULK_INVITATIONS in the API). */
export const MAX_INVITATIONS = 200;
/** Invalid entries stay in the list so that they can be corrected; beyond this many, pasting stops (a stray paste of a whole document). */
const MAX_ENTRIES = 60;
export const INVITATION_VALID_DAYS = 7;

/** Same shape the API enforces (`isInvitableEmail`): something@something.xx — never "must belong to the firm's domain". */
const EMAIL_SHAPE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/;
export const isReadableAddress = (email: string): boolean => email.length <= 255 && EMAIL_SHAPE.test(email);

const clean = (piece: string) => piece.replace(/^[<"'(]+|[>"'),.]+$/g, '').trim().toLowerCase();

/**
 * Splits what was typed or pasted — one per line, separated by commas, semicolons, spaces or tabs (a spreadsheet column), or copied from a mail header ("Marie Dupont
 * <marie@cabinet.fr>; Jean …") — into cleaned addresses, in order. An address between < > wins over the words around it, so a display name is never read as an address.
 */
export function splitAddresses(raw: string): string[] {
  const out: string[] = [];
  // A quoted display name may hold a comma ("Martin, Jean" <jean@…>): it goes before the text is cut at commas.
  for (const segment of raw.replace(/"[^"]*"\s*(?=<)/g, ' ').split(/[\n\r;,]+/)) {
    const angle = segment.match(/<([^<>\s]+)>/);
    const pieces = angle ? [angle[1]] : segment.split(/[\s\t]+/);
    for (const piece of pieces) {
      const email = clean(piece);
      if (email) out.push(email);
    }
  }
  return out;
}

export type AddResult = {
  list: string[];
  /** Addresses that were new and are now in the list. */
  added: string[];
  /** Typed again although already in the list: ignored, and said so. */
  duplicates: string[];
  /** Readable addresses that did not fit under the limit: NOT added, so that nothing is dropped silently. */
  overflow: string[];
};

export const readable = (list: string[]): string[] => list.filter(isReadableAddress);
export const unreadable = (list: string[]): string[] => list.filter((e) => !isReadableAddress(e));

/** Adds typed or pasted text to the list: no double, no more than `max` readable addresses; what was refused is returned, never lost. */
export function addAddresses(list: string[], raw: string, max = MAX_ADDRESSES): AddResult {
  const next = [...list];
  const known = new Set(list);
  const added: string[] = [];
  const duplicates: string[] = [];
  const overflow: string[] = [];
  let validCount = readable(list).length;
  for (const email of splitAddresses(raw)) {
    if (known.has(email)) { if (!duplicates.includes(email)) duplicates.push(email); continue; }
    const ok = isReadableAddress(email);
    if ((ok && validCount >= max) || next.length >= MAX_ENTRIES) { if (!overflow.includes(email)) overflow.push(email); continue; }
    known.add(email);
    next.push(email);
    added.push(email);
    if (ok) validCount += 1;
  }
  return { list: next, added, duplicates, overflow };
}

export const removeAddress = (list: string[], email: string): string[] => list.filter((e) => e !== email);

export const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

// ── The clients ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Estimate = {
  people: number;
  clients: number;
  /** Clients that are not active: the server refuses to invite there ("réactivez-la avant d'y inviter"). */
  inactive: number;
  /** The most invitations this can produce: one per person and per ACTIVE client. The server can only lower it (already members, refused rights). */
  atMost: number;
  /** addresses × clients over the server's limit: the request would be refused. */
  overLimit: boolean;
};

export function estimate(people: number, clients: Array<{ status: OrgStatus }>): Estimate {
  const inactive = clients.filter((c) => c.status !== 'ACTIVE').length;
  const asked = people * clients.length;
  return { people, clients: clients.length, inactive, atMost: people * (clients.length - inactive), overLimit: asked > MAX_INVITATIONS };
}

/** What is still missing before the invitations can be checked, in the order the form is read. Empty = ready. */
export function missingSteps(args: { readableCount: number; unreadableCount: number; clients: number; overLimit: boolean }): string[] {
  const out: string[] = [];
  if (args.readableCount === 0) out.push('Ajoutez au moins une adresse e-mail.');
  if (args.unreadableCount > 0) out.push(`Corrigez ou retirez ${plural(args.unreadableCount, 'adresse illisible', 'adresses illisibles')}.`);
  if (args.clients === 0) out.push('Choisissez au moins un client.');
  if (args.overLimit) out.push(`Au plus ${MAX_INVITATIONS} invitations par envoi (personnes × clients) : réduisez l’un ou l’autre.`);
  return out;
}

// ── Roles ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type InviteRole = 'ANALYST' | 'ADMIN' | 'OWNER';
export const ROLE_CHOICES: Array<{ value: InviteRole; label: string; line: string; restricted: boolean }> = [
  { value: 'ANALYST', label: 'Analyste', line: 'Consulte les résultats, les rapports et les équipes. Ne modifie rien.', restricted: false },
  { value: 'ADMIN', label: 'Administrateur', line: 'Gère le quotidien : campagnes, employés, formations, réglages. Pas la gestion des rôles.', restricted: true },
  { value: 'OWNER', label: 'Propriétaire', line: 'Tous les droits sur le client, y compris les rôles et les accès.', restricted: true },
];
export const roleLabel = (role: InviteRole): string => ROLE_CHOICES.find((r) => r.value === role)!.label;

// ── Reading the server's preview back ───────────────────────────────────────────────────────────────────────────────────────────────

export type Figures = {
  /** Invitations that will leave (preview) or left (result): the server's own count, per client, summed. */
  invitations: number;
  alreadyMember: number;
  /** Created, but the e-mail could not leave: to be resent from the client. */
  notDelivered: number;
  clientsOk: number;
  clientsRefused: number;
  clientsFailed: number;
  clientsNothing: number;
};

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** The totals of a run, from what each client answered. A client's own count is exact: it is computed with the rules that will apply when sending. */
export function figuresOf(run: Pick<BulkRun, 'results'>): Figures {
  const f: Figures = { invitations: 0, alreadyMember: 0, notDelivered: 0, clientsOk: 0, clientsRefused: 0, clientsFailed: 0, clientsNothing: 0 };
  for (const r of run.results) {
    if (r.outcome === 'OK') { f.clientsOk += 1; f.invitations += num(r.detail?.invited); }
    else if (r.outcome === 'REFUSED') f.clientsRefused += 1;
    else if (r.outcome === 'FAILED') f.clientsFailed += 1;
    else f.clientsNothing += 1;
    f.alreadyMember += num(r.detail?.alreadyMember);
    f.notDelivered += num(r.detail?.notDelivered);
  }
  return f;
}

/** A short reading of one client's verdict: "2 invitations · 1 déjà membre", or the reason it refused. */
export function clientLine(result: BulkRun['results'][number], dryRun: boolean): string {
  const invited = num(result.detail?.invited);
  const already = num(result.detail?.alreadyMember);
  if (result.outcome === 'OK') {
    const parts = [plural(invited, dryRun ? 'invitation sera envoyée' : 'invitation envoyée', dryRun ? 'invitations seront envoyées' : 'invitations envoyées')];
    if (already) parts.push(`${plural(already, 'personne déjà membre', 'personnes déjà membres')}, écartée${already > 1 ? 's' : ''}`);
    if (num(result.detail?.notDelivered)) parts.push(`${plural(num(result.detail?.notDelivered), 'e-mail non remis', 'e-mails non remis')}`);
    return parts.join(' · ');
  }
  return result.message;
}
