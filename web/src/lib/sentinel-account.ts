// Model of one account's page (/sentinel/identities/[id]): its directory attributes in words, how each privilege is held, and which finding rests on which
// piece of evidence. Nothing here decides a risk: values come from GET /sentinel/identities/:id, findings and their evidence from the API's own rules.

import { shortDate, SEVERITIES, type Finding, type IdentityDetail, type Severity } from './sentinel';

export type Signals = Record<string, unknown>;
export type AttributeTone = 'flag' | 'neutral' | 'protected' | 'unknown';
export type AccountAttribute = { key: string; label: string; technical: string; value: string; tone: AttributeTone; note: string };

type AttributeSpec = {
  key: string;
  label: string;
  technical: string;
  /** True when the attribute being set is the exposure (PASSWD_NOTREQD), false when being set protects (NOT_DELEGATED). */
  setIsExposure: boolean;
  set: string;
  unset: string;
  /** Read only by agent 1.1.0 and later: absent means not collected, never "not set". */
  recent?: true;
};

/** The account flags Sentinel collects from Active Directory (agent normalize.mjs), in the directory's own terms and in words. */
const AD_FLAGS: AttributeSpec[] = [
  { key: 'passwordNotRequired', label: 'Mot de passe non requis', technical: 'userAccountControl · PASSWD_NOTREQD', setIsExposure: true, set: 'Le domaine accepte un mot de passe vide pour ce compte, quelle que soit sa stratégie. Cela ne prouve pas que le mot de passe actuel est vide.', unset: 'Le compte suit la stratégie de mots de passe du domaine.' },
  { key: 'preAuthNotRequired', label: 'Pré-authentification Kerberos désactivée', technical: 'userAccountControl · DONT_REQ_PREAUTH', setIsExposure: true, set: 'N’importe qui peut demander une réponse chiffrée avec son mot de passe et tenter de la casser hors ligne (AS-REP roasting).', unset: 'Kerberos exige la pré-authentification.' },
  { key: 'unconstrainedDelegation', label: 'Délégation non contrainte', technical: 'userAccountControl · TRUSTED_FOR_DELEGATION', setIsExposure: true, set: 'Le compte peut se faire passer pour quiconque s’y authentifie, vers n’importe quel service.', unset: 'Aucune délégation non contrainte.' },
  { key: 'constrainedDelegation', label: 'Délégation contrainte', technical: 'TRUSTED_TO_AUTH_FOR_DELEGATION ou msDS-AllowedToDelegateTo', setIsExposure: true, set: 'Le compte peut agir au nom d’autres utilisateurs vers les services listés.', unset: 'Aucune délégation contrainte.' },
  { key: 'notDelegated', label: 'Protégé contre la délégation', technical: 'userAccountControl · NOT_DELEGATED', setIsExposure: false, set: 'Le compte est marqué sensible : aucun service ne peut emprunter son identité.', unset: 'Non positionné : un service autorisé à déléguer pourrait emprunter son identité. Ce n’est pas, à lui seul, une faille exploitée.', recent: true },
  { key: 'protectedUsers', label: 'Membre de Protected Users', technical: 'Groupe Protected Users (direct ou imbriqué)', setIsExposure: false, set: 'Kerberos renforcé : pas de NTLM, pas de délégation, pas de mise en cache des identifiants.', unset: 'Le compte ne bénéficie pas des protections de ce groupe.', recent: true },
  { key: 'passwordNeverExpires', label: 'Mot de passe sans expiration', technical: 'userAccountControl · DONT_EXPIRE_PASSWORD', setIsExposure: true, set: 'Le mot de passe n’est jamais renouvelé de force.', unset: 'Le mot de passe expire selon la stratégie du domaine.' },
  { key: 'reversibleEncryption', label: 'Chiffrement réversible du mot de passe', technical: 'userAccountControl · ENCRYPTED_TEXT_PWD_ALLOWED', setIsExposure: true, set: 'Le mot de passe est stocké de façon récupérable en clair.', unset: 'Non autorisé.', recent: true },
  { key: 'desOnly', label: 'Kerberos DES uniquement', technical: 'userAccountControl · USE_DES_KEY_ONLY', setIsExposure: true, set: 'Le compte n’utilise qu’un chiffrement obsolète et cassable.', unset: 'Non positionné.', recent: true },
  { key: 'hasSpn', label: 'SPN déclaré', technical: 'servicePrincipalName', setIsExposure: true, set: 'Un service est rattaché au compte : son mot de passe peut être attaqué hors ligne (Kerberoasting). Suggère un compte de service, sans le prouver.', unset: 'Aucun SPN.' },
  { key: 'adminCount', label: 'Marqué par AdminSDHolder', technical: 'adminCount = 1', setIsExposure: true, set: 'Le compte est ou a été membre d’un groupe protégé. Ne prouve pas un privilège actuel : les privilèges réellement observés sont listés à part.', unset: 'Jamais marqué comme membre d’un groupe protégé.' },
];

/**
 * The directory attributes of an Active Directory account, as collected. An attribute the agent did not report is said "Non collecté", never "Non".
 * Flags that are set come first. Not for Microsoft 365 accounts: their sign-in posture is read elsewhere (MFA, roles).
 */
export function accountAttributes(account: Pick<IdentityDetail, 'source'> & { signals: Signals | null }): AccountAttribute[] {
  if (account.source !== 'AD') return [];
  const signals = account.signals ?? {};
  const rows = AD_FLAGS.map((spec): AccountAttribute => {
    const value = signals[spec.key];
    if (typeof value !== 'boolean') return { key: spec.key, label: spec.label, technical: spec.technical, value: 'Non collecté', tone: 'unknown', note: spec.recent ? 'Lu à partir de l’agent 1.1.0 : la collecte n’en a rien dit. Inconnu, pas « non positionné ».' : 'La collecte n’en a rien dit.' };
    // An unset protection (NOT_DELEGATED, Protected Users) is the norm for most accounts: it is said, not flagged. The rule that cares (tier 0) links here.
    const tone: AttributeTone = value ? (spec.setIsExposure ? 'flag' : 'protected') : 'neutral';
    return { key: spec.key, label: spec.label, technical: spec.technical, value: value ? 'Positionné' : 'Non positionné', tone, note: value ? spec.set : spec.unset };
  });
  const rank: Record<AttributeTone, number> = { flag: 0, protected: 1, neutral: 2, unknown: 3 };
  return rows.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

/** Dates the directory gives about the password and the account's own expiry, when collected. */
export function accountDates(account: Pick<IdentityDetail, 'source' | 'createdAtSource'> & { signals: Signals | null }): Array<{ key: string; label: string; technical: string; value: string }> {
  const signals = account.signals ?? {};
  const out: Array<{ key: string; label: string; technical: string; value: string }> = [];
  if (account.createdAtSource) out.push({ key: 'createdAtSource', label: 'Créé dans l’annuaire', technical: account.source === 'AD' ? 'whenCreated' : 'createdDateTime', value: shortDate(account.createdAtSource) });
  if (account.source !== 'AD') return out;
  if ('passwordLastSetAt' in signals) out.push({ key: 'passwordLastSetAt', label: 'Dernier changement de mot de passe', technical: 'pwdLastSet', value: typeof signals.passwordLastSetAt === 'string' ? shortDate(signals.passwordLastSetAt) : 'Jamais, ou à changer à la prochaine connexion' });
  if ('accountExpiresAt' in signals) out.push({ key: 'accountExpiresAt', label: 'Expiration du compte', technical: 'accountExpires', value: typeof signals.accountExpiresAt === 'string' ? shortDate(signals.accountExpiresAt) : 'Jamais' });
  return out;
}

type Privilege = IdentityDetail['privileges'][number];
export type PrivilegePath = { assignment: string; label: string; help: string; chain: string[]; firstSeenAt: string; lastSeenAt: string | null; current: boolean };
export type PrivilegeGroup = { name: string; tier: number; type: string; scope: string | null; paths: PrivilegePath[] };

const ASSIGNMENT_WORDS: Record<string, { label: string; help: string }> = {
  DIRECT: { label: 'Membre direct', help: 'Le compte figure lui-même dans les membres du groupe.' },
  NESTED: { label: 'Hérité par imbrication', help: 'Le compte est membre d’un groupe qui est lui-même membre de ce groupe : le privilège est obtenu indirectement.' },
  PRIMARY_GROUP: { label: 'Groupe principal', help: 'Le groupe est le groupe principal du compte (primaryGroupID) : cette appartenance n’apparaît pas dans la liste des membres du groupe.' },
  PERMANENT: { label: 'Attribution permanente', help: 'Le rôle est actif en permanence, sans date de fin.' },
  TIME_BOUND: { label: 'Attribution temporaire', help: 'Le rôle est actif jusqu’à une date de fin.' },
  ACTIVATED: { label: 'Activé (PIM)', help: 'Le rôle éligible a été activé pour une durée limitée.' },
  ELIGIBLE: { label: 'Éligible (PIM)', help: 'Le compte peut activer ce rôle ; il ne le détient pas tant qu’il ne l’active pas.' },
  ACTIVE_UNKNOWN: { label: 'Actif, durée non vérifiable', help: 'Le rôle est actif, mais la source ne dit pas s’il est permanent ou temporaire.' },
};
const ASSIGNMENT_ORDER = ['DIRECT', 'PERMANENT', 'ACTIVE_UNKNOWN', 'ACTIVATED', 'TIME_BOUND', 'PRIMARY_GROUP', 'NESTED', 'ELIGIBLE'];

/**
 * How the account reaches the group, from the account up. The API stores `via` from the sensitive group down (its first nested group first), so it is read
 * backwards: account → innermost group → … → the sensitive group.
 */
export function privilegeChain(privilege: Pick<Privilege, 'name' | 'via'>): string[] {
  return ['Ce compte', ...[...privilege.via].reverse(), privilege.name];
}

/**
 * Privileges grouped by group or role, each with every way it is held (direct, nested, primary group, eligible…), never merged into one. `accountLastSeenAt`:
 * a privilege not seen at the account's last collection is said so (a partial collection keeps it until a complete one).
 */
export function privilegeGroups(privileges: Privilege[], accountLastSeenAt: string | null): PrivilegeGroup[] {
  const groups = new Map<string, PrivilegeGroup>();
  for (const p of privileges) {
    const id = `${p.type}|${p.name}`;
    const group = groups.get(id) ?? { name: p.name, tier: p.tier, type: p.type, scope: p.scope, paths: [] };
    const words = ASSIGNMENT_WORDS[p.assignment] ?? { label: p.assignment, help: '' };
    const lastSeenAt = p.lastSeenAt ?? null;
    group.paths.push({ assignment: p.assignment, label: words.label, help: words.help, chain: privilegeChain(p), firstSeenAt: p.firstSeenAt, lastSeenAt, current: !lastSeenAt || !accountLastSeenAt || new Date(lastSeenAt).getTime() >= new Date(accountLastSeenAt).getTime() });
    group.tier = Math.min(group.tier, p.tier);
    groups.set(id, group);
  }
  for (const g of groups.values()) g.paths.sort((a, b) => ASSIGNMENT_ORDER.indexOf(a.assignment) - ASSIGNMENT_ORDER.indexOf(b.assignment));
  return [...groups.values()].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'fr'));
}

/** Where a role or group applies, in words. */
export function scopeLabel(group: Pick<PrivilegeGroup, 'type' | 'scope'>): string | null {
  if (!group.scope) return null;
  if (group.type === 'AD_GROUP') return `Domaine ${group.scope}`;
  if (group.scope === '/') return 'Tout l’annuaire';
  if (group.scope.startsWith('/administrativeUnits/')) return 'Une unité administrative';
  return group.scope;
}

export const TIER_WORDS: Record<number, { label: string; help: string }> = {
  0: { label: 'Niveau 0', help: 'Niveau 0 selon la classification de Sentinel : ce groupe ou rôle donne le contrôle de tout l’annuaire (domaine, forêt ou tenant).' },
  1: { label: 'Niveau 1', help: 'Niveau 1 selon la classification de Sentinel : groupe ou rôle sensible, sans contrôle direct de tout l’annuaire.' },
};

/** Account-flag values that rules put in `evidence.flag`, mapped to the collected attribute they come from. */
const FLAG_ATTRIBUTE: Record<string, string> = { PASSWD_NOTREQD: 'passwordNotRequired', DONT_REQ_PREAUTH: 'preAuthNotRequired', TRUSTED_FOR_DELEGATION: 'unconstrainedDelegation', CONSTRAINED_DELEGATION: 'constrainedDelegation', ENCRYPTED_TEXT_PWD_ALLOWED: 'reversibleEncryption', USE_DES_KEY_ONLY: 'desOnly' };
const DIRECT_ATTRIBUTE: Record<string, string> = { adminCount: 'adminCount', notDelegated: 'notDelegated', protectedUsers: 'protectedUsers', hasSpn: 'hasSpn', passwordNeverExpires: 'passwordNeverExpires', passwordLastSetAt: 'passwordLastSetAt' };

export type EvidenceRef = { kind: 'attribute'; key: string } | { kind: 'privilege'; name: string } | { kind: 'activity' } | { kind: 'mfa' };

/** What a finding rests on, read only from its own evidence: the attributes, privileges, activity or MFA it names. Nothing is inferred beyond that. */
export function evidenceRefs(finding: Pick<Finding, 'evidence'>): EvidenceRef[] {
  const e = finding.evidence ?? {};
  const out: EvidenceRef[] = [];
  const push = (ref: EvidenceRef) => { if (!out.some((r) => JSON.stringify(r) === JSON.stringify(ref))) out.push(ref); };
  if (typeof e.flag === 'string' && FLAG_ATTRIBUTE[e.flag]) push({ kind: 'attribute', key: FLAG_ATTRIBUTE[e.flag] });
  // passwordNeverExpires is context in some evidence (false or null there): it points at the attribute only when set.
  for (const [key, attribute] of Object.entries(DIRECT_ATTRIBUTE)) if (key in e && (key !== 'passwordNeverExpires' || e[key] === true)) push({ kind: 'attribute', key: attribute });
  for (const list of [e.groups, e.roles]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const name = typeof item === 'string' ? item : item && typeof item === 'object' && typeof (item as { group?: unknown }).group === 'string' ? (item as { group: string }).group : null;
      if (name) push({ kind: 'privilege', name });
    }
  }
  if ('lastLogonTimestamp' in e || 'lastActivityAt' in e || 'inactiveDays' in e) push({ kind: 'activity' });
  if ('isMfaRegistered' in e || 'methods' in e || 'isMfaCapable' in e) push({ kind: 'mfa' });
  return out;
}

/** The findings that rest on one piece of evidence, for the reverse link (attribute → finding). Resolved findings are left out. */
export function findingsOn(findings: Finding[], ref: EvidenceRef): Finding[] {
  const key = JSON.stringify(ref);
  return findings.filter((f) => f.state !== 'RESOLVED' && evidenceRefs(f).some((r) => JSON.stringify(r) === key));
}

/** Anchor ids on the page, so a finding can point at its evidence and back. */
export const anchorOf = (ref: EvidenceRef) => (ref.kind === 'attribute' ? `attribut-${ref.key}` : ref.kind === 'privilege' ? `privilege-${ref.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ref.kind === 'activity' ? 'activite' : 'mfa');

const SHORT_TECHNICAL: Record<string, string> = { passwordLastSetAt: 'pwdLastSet', protectedUsers: 'Protected Users', constrainedDelegation: 'Délégation contrainte', hasSpn: 'servicePrincipalName' };

/** The words of a link from a finding to its evidence. */
export function refLabel(ref: EvidenceRef, attributes: AccountAttribute[]): string {
  if (ref.kind === 'attribute') return SHORT_TECHNICAL[ref.key] ?? attributes.find((a) => a.key === ref.key)?.technical.split(' · ').at(-1) ?? ref.key;
  if (ref.kind === 'privilege') return ref.name;
  return ref.kind === 'activity' ? 'Dernière activité' : 'MFA';
}

/** Open findings counted by severity, most severe first; only the severities present. */
export function openTally(findings: Finding[]): Array<{ severity: Severity; count: number }> {
  return SEVERITIES.map((severity) => ({ severity, count: findings.filter((f) => f.state === 'OPEN' && f.severity === severity).length })).filter((t) => t.count > 0);
}

/** The findings in the order the page reads them: open by severity, then not verifiable; resolved apart. The API already sorts by severity. */
export function splitFindings(findings: Finding[]) {
  return { open: findings.filter((f) => f.state === 'OPEN'), unverifiable: findings.filter((f) => f.state === 'NOT_VERIFIABLE'), resolved: findings.filter((f) => f.state === 'RESOLVED') };
}
