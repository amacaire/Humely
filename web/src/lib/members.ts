// Pure helpers (Vitest-testable) of the "Membres & rôles" screens: who may act on whom, the combined members + invitations list with its filter
// and pages, and how a pasted list of addresses is read. The API re-checks every rule; these only keep the interface honest.

import { tx } from './i18n';
export type MemberRole = 'OWNER' | 'ADMIN' | 'ANALYST';
const RANK: Record<MemberRole, number> = { OWNER: 3, ADMIN: 2, ANALYST: 1 };

/** Mirror of the API's hierarchy rule: nobody acts on a member ranked above them (an ADMIN never on an OWNER). */
export const canActOn = (actor: MemberRole | undefined, target: MemberRole): boolean => (actor ? RANK[actor] >= RANK[target] : false);
/** Taking the OWNER or ADMIN status away — a demotion or a removal — needs « Gérer les rôles », like conferring it (the API enforces it too, rule of 2026-12-11). */
export const mayEndElevated = (target: MemberRole, canManageRoles: boolean): boolean => target === 'ANALYST' || canManageRoles;

export type InvitationState = 'PENDING' | 'EXPIRED';
export type InvitationRow = { id: string; email: string; role: MemberRole; customRoleId: string | null; state: InvitationState; invitedByName: string; expiresAt: string; lastSentAt: string; sendCount: number; canResend: boolean };
export type MemberRow = { id: string; email: string; name: string; role: MemberRole; customRoleId: string | null };

export type StatusFilter = 'ALL' | 'MEMBERS' | 'PENDING' | 'EXPIRED';
export type ListEntry = { kind: 'member'; key: string; member: MemberRow } | { kind: 'invitation'; key: string; invitation: InvitationRow };

/** « OWNER », « ADMIN », « ANALYST » or « custom:<id> »: the same value as the role choice of the access editor ('' = any role). */
export const roleChoiceOf = (role: MemberRole, customRoleId: string | null): string => (customRoleId ? `custom:${customRoleId}` : role);

/** One list: the members, then the invitations still open or expired — narrowed by a search term, a status and a role. */
export function buildList(members: MemberRow[], invitations: InvitationRow[], term: string, status: StatusFilter, role = ''): ListEntry[] {
  const needle = term.trim().toLowerCase();
  const out: ListEntry[] = [];
  if (status === 'ALL' || status === 'MEMBERS') {
    for (const member of members) {
      if (role && roleChoiceOf(member.role, member.customRoleId) !== role) continue;
      if (!needle || member.name.toLowerCase().includes(needle) || member.email.toLowerCase().includes(needle)) out.push({ kind: 'member', key: member.id, member });
    }
  }
  for (const invitation of invitations) {
    if (role && roleChoiceOf(invitation.role, invitation.customRoleId) !== role) continue;
    const wanted = status === 'ALL' || (status === 'PENDING' && invitation.state === 'PENDING') || (status === 'EXPIRED' && invitation.state === 'EXPIRED');
    if (wanted && (!needle || invitation.email.toLowerCase().includes(needle))) out.push({ kind: 'invitation', key: `inv-${invitation.id}`, invitation });
  }
  return out;
}

export const PAGE_SIZE = 25;
export function paginate<T>(items: T[], page: number, size = PAGE_SIZE): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  return { items: items.slice((current - 1) * size, current * size), page: current, pages };
}

/** Addresses typed or pasted (one per line, or separated by commas, semicolons, spaces): cleaned, distinct, the unreadable ones apart. */
export function parseEmails(raw: string): { valid: string[]; invalid: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const piece of raw.split(/[\s,;]+/)) {
    const email = piece.replace(/^<|>$/g, '').trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    (/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/.test(email) && email.length <= 255 ? valid : invalid).push(email);
  }
  return { valid, invalid };
}

/** French source keys (`tx`): displayed with `t(…)`. */
export const INVITE_STATUS_LABEL: Record<string, string> = {
  SENT: tx('Invitation envoyée'),
  REFRESHED: tx('Invitation renvoyée (le lien précédent ne fonctionne plus)'),
  NOT_SENT: tx('Invitation créée, mais l’e-mail n’a pas pu partir — renvoyez-la depuis la liste'),
  ALREADY_MEMBER: tx('Déjà membre de l’organisation'),
  INVALID: tx('Adresse invalide'),
  TOO_MANY_SENDS: tx('Trop de renvois : annulez l’invitation et créez-en une nouvelle'),
};
