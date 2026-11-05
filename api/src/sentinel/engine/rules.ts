import { personPolicyCoverage, tenantPolicyPosture } from './ca-analysis';
import { GLOBAL_ADMINISTRATOR_ROLE, hasPhishingResistantMethod } from './entra-normalize';
import type { ConnectionState, Correlation, DatasetKey, Hit, Identity, Privilege, RuleVerdict, SentinelThresholds, Severity, SubjectScope } from './types';

/**
 * The catalogue of controls: one object per rule, versioned, each stating what it needs, how it can conclude and what it cannot see. Rules only say what they saw; whether their
 * silence means anything is decided by evaluate.ts from what was really collected. Bump `version` when the logic changes meaning.
 */

export type RuleEnvironment = 'ENTRA' | 'AD' | 'HYBRID' | 'ANY';
export type RuleCategory = 'MFA' | 'PRIVILEGE' | 'HYGIENE' | 'HYBRID' | 'COLLECTION';

export type RuleContext = {
  now: Date;
  thresholds: SentinelThresholds;
  connection: ConnectionState | null;
  /** Accounts of this scope still present in their source. Service principals are in `identities` only where a rule asks for them. */
  identities: Identity[];
  privileges: Privilege[];
  privilegesOf: (identityId: string) => Privilege[];
  allIdentities: Map<string, Identity>;
  correlations: Correlation[];
  uncorrelatedCloud: string[];
};

export type Rule = {
  id: string;
  version: number;
  name: string;
  description: string;
  environment: RuleEnvironment;
  category: RuleCategory;
  severity: Severity;
  rationale: string;
  requires: DatasetKey[];
  limits: string;
  conclusions: { risk: string; pass: string; unknown: string };
  recommendation: string;
  /** Same risk through two sources: a confirmed identity with hits in both keeps one counted finding. */
  family?: string;
  /** Nothing the source holds can answer: the control is shown as not verifiable, whatever was collected. */
  neverVerifiable?: boolean;
  /** Runs on the state of the connection itself, so a failed collection does not silence it. */
  aboutCollection?: boolean;
  evaluate: (ctx: RuleContext) => RuleVerdict;
};

const DAY_MS = 86_400_000;
/** lastLogonTimestamp replicates with a lag of up to 14 days by default: the threshold is widened by that much before calling an account inactive. */
const AD_LOGON_REPLICATION_MARGIN_DAYS = 14;
const GLOBAL_ADMIN_LIMIT = 5;
const RECENT_PRIVILEGE_DAYS = 30;

const scopeOf = (identity: Identity): SubjectScope => (identity.source === 'ENTRA' ? 'CLOUD' : 'LOCAL');
const labelOf = (identity: Identity) => identity.displayName ?? identity.principalName ?? identity.accountName ?? identity.sourceObjectId;
const accountHit = (identity: Identity, evidence: Record<string, unknown>, severity?: Severity): Hit => ({
  subjectId: identity.id,
  identityId: identity.id,
  connectionId: identity.connectionId,
  subjectScope: scopeOf(identity),
  subjectLabel: labelOf(identity),
  severity,
  evidence: { principalName: identity.principalName, ...evidence },
});
const scopeHit = (ctx: RuleContext, subjectId: string, evidence: Record<string, unknown>, severity?: Severity): Hit => ({
  subjectId,
  identityId: null,
  connectionId: ctx.connection?.id ?? null,
  subjectScope: ctx.connection?.kind === 'AD' ? 'LOCAL' : 'CLOUD',
  subjectLabel: ctx.connection?.label ?? 'Environnement',
  severity,
  evidence,
});

const peopleAccounts = (ctx: RuleContext) => ctx.identities.filter((i) => i.kind === 'USER' || i.kind === 'GUEST');
const enabledPeople = (ctx: RuleContext) => peopleAccounts(ctx).filter((i) => i.enabled === true);
const roleNames = (privileges: Privilege[]) => [...new Set(privileges.map((p) => p.name))];
const topTier = (privileges: Privilege[]) => Math.min(...privileges.map((p) => p.tier));
const inactiveSince = (identity: Identity, thresholdDays: number, now: Date) => identity.lastActivityAt !== null && now.getTime() - identity.lastActivityAt.getTime() > thresholdDays * DAY_MS;
const daysSince = (date: Date, now: Date) => Math.floor((now.getTime() - date.getTime()) / DAY_MS);
const adMarginDays = (t: SentinelThresholds) => t.inactivityDays + AD_LOGON_REPLICATION_MARGIN_DAYS;
const isDate = (d: Date | null) => (d ? d.toISOString() : null);

function verdict(hits: Hit[] = [], undetermined: string[] = []): RuleVerdict {
  return { hits, undetermined };
}

export const RULES: Rule[] = [
  {
    id: 'ENTRA_MFA_NOT_REGISTERED', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'MEDIUM', recommendation: 'REGISTER_MFA',
    name: 'Comptes actifs sans méthode MFA enregistrée',
    description: 'Comptes cloud activés que Microsoft déclare sans méthode MFA enregistrée (les comptes privilégiés ont leur propre contrôle).',
    rationale: 'Sans méthode enregistrée, un mot de passe volé suffit dès qu’aucune politique n’impose l’enregistrement.',
    requires: ['users', 'mfaRegistration'],
    limits: 'Le rapport Microsoft ne couvre pas les comptes désactivés. Enregistré ne veut pas dire exigé à chaque connexion.',
    conclusions: { risk: 'Microsoft indique isMfaRegistered = false.', pass: 'Tous les comptes actifs évaluables ont une méthode enregistrée.', unknown: 'Compte absent du rapport d’enregistrement.' },
    evaluate: (ctx) => {
      const scope = enabledPeople(ctx).filter((i) => ctx.privilegesOf(i.id).length === 0);
      return verdict(
        scope.filter((i) => i.mfaStatus === 'NOT_REGISTERED').map((i) => accountHit(i, { isMfaRegistered: false, accountType: i.kind })),
        scope.filter((i) => i.mfaStatus === 'UNKNOWN').map((i) => i.id),
      );
    },
  },
  {
    id: 'ENTRA_MFA_NOT_CAPABLE', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'LOW', recommendation: 'REGISTER_MFA',
    name: 'Méthode enregistrée mais capacité MFA insuffisante',
    description: 'Compte déclaré enregistré, mais que Microsoft ne considère pas capable de réaliser une MFA avec les méthodes autorisées.',
    rationale: 'La méthode enregistrée peut ne plus être autorisée par la politique de méthodes du tenant : le compte n’est pas prêt pour une exigence MFA.',
    requires: ['users', 'mfaRegistration'],
    limits: 'Repose sur l’indicateur isMfaCapable, calculé par Microsoft.',
    conclusions: { risk: 'isMfaRegistered = true et isMfaCapable = false.', pass: 'Aucun compte enregistré n’est déclaré incapable.', unknown: 'Indicateur non fourni par Microsoft.' },
    evaluate: (ctx) => {
      const registered = enabledPeople(ctx).filter((i) => i.mfaStatus === 'REGISTERED');
      return verdict(registered.filter((i) => i.mfaCapable === false).map((i) => accountHit(i, { isMfaRegistered: true, isMfaCapable: false })), registered.filter((i) => i.mfaCapable === null).map((i) => i.id));
    },
  },
  {
    id: 'ENTRA_MFA_COVERAGE_UNDETERMINED', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'INFO', recommendation: 'RESTORE_COLLECTION',
    name: 'Comptes dont l’état MFA est inconnu',
    description: 'Comptes actifs pour lesquels aucune donnée d’enregistrement n’est disponible, signalés plutôt que comptés comme protégés.',
    rationale: 'Un taux calculé sans eux serait trompeur. Ils restent visibles comme population non évaluable.',
    requires: ['users', 'mfaRegistration'],
    limits: 'Ne dit rien du risque réel de ces comptes.',
    conclusions: { risk: 'Sans objet : ce contrôle ne produit pas de risque.', pass: 'L’état MFA de tous les comptes actifs est connu.', unknown: 'Des comptes actifs sont absents du rapport.' },
    evaluate: (ctx) => verdict([], enabledPeople(ctx).filter((i) => i.mfaStatus === 'UNKNOWN').map((i) => i.id)),
  },
  {
    id: 'ENTRA_PRIV_NO_MFA', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'CRITICAL', recommendation: 'PROTECT_PRIVILEGED_MFA',
    name: 'Comptes privilégiés sans méthode MFA enregistrée',
    description: 'Compte actif détenant un rôle d’annuaire sensible (actif ou éligible) sans méthode MFA enregistrée.',
    rationale: 'Un mot de passe compromis sur ce compte donne le contrôle de tout ou partie du tenant.',
    requires: ['users', 'roles', 'mfaRegistration'],
    limits: 'Porte sur les rôles intégrés suivis par Humely. Un rôle personnalisé n’est pas évalué.',
    conclusions: { risk: 'Rôle sensible observé et isMfaRegistered = false.', pass: 'Tous les comptes privilégiés évaluables ont une méthode enregistrée.', unknown: 'Compte privilégié absent du rapport d’enregistrement.' },
    evaluate: (ctx) => {
      const hits: Hit[] = [];
      const undetermined: string[] = [];
      for (const identity of enabledPeople(ctx)) {
        const privileges = ctx.privilegesOf(identity.id);
        if (privileges.length === 0) continue;
        if (identity.mfaStatus === 'UNKNOWN') undetermined.push(identity.id);
        if (identity.mfaStatus === 'NOT_REGISTERED') hits.push(accountHit(identity, { roles: roleNames(privileges), isMfaRegistered: false }, topTier(privileges) === 0 ? 'CRITICAL' : 'HIGH'));
      }
      return verdict(hits, undetermined);
    },
  },
  {
    id: 'ENTRA_PRIV_WEAK_METHODS', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'MEDIUM', recommendation: 'PHISHING_RESISTANT_ADMINS',
    name: 'Comptes à privilèges maximaux sans méthode résistante au phishing',
    description: 'Compte de niveau 0 dont les méthodes enregistrées peuvent toutes être relayées par une page de phishing.',
    rationale: 'Les notifications et codes à usage unique sont interceptables en temps réel. Les clés FIDO2, Windows Hello et les certificats ne le sont pas.',
    requires: ['users', 'roles', 'mfaRegistration'],
    limits: 'Regarde ce qui est enregistré, pas la méthode réellement utilisée à la connexion.',
    conclusions: { risk: 'Aucune méthode résistante parmi celles enregistrées.', pass: 'Chaque compte de niveau 0 évaluable en possède au moins une.', unknown: 'Liste des méthodes non fournie.' },
    evaluate: (ctx) => {
      const hits: Hit[] = [];
      const undetermined: string[] = [];
      for (const identity of enabledPeople(ctx).filter((i) => i.mfaStatus === 'REGISTERED')) {
        const privileges = ctx.privilegesOf(identity.id).filter((p) => p.tier === 0);
        if (privileges.length === 0) continue;
        const resistant = hasPhishingResistantMethod(identity.mfaMethods);
        if (resistant === null) undetermined.push(identity.id);
        if (resistant === false) hits.push(accountHit(identity, { roles: roleNames(privileges), methods: identity.mfaMethods }));
      }
      return verdict(hits, undetermined);
    },
  },
  {
    id: 'ENTRA_PRIV_CA_EXCLUDED', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'HIGH', recommendation: 'REVIEW_CA_EXCLUSIONS',
    name: 'Comptes privilégiés exclus ou hors des politiques MFA',
    description: 'Compte privilégié exclu d’une politique imposant la MFA, ou visé par aucune alors que le tenant en applique.',
    rationale: 'Une exclusion oubliée laisse le compte le plus sensible en dehors de la protection décidée pour tous.',
    requires: ['users', 'roles', 'caPolicies', 'securityDefaults'],
    limits: 'Analyse de configuration : ne prouve pas ce qui se passe à chaque connexion. Une exclusion peut être un compte de secours légitime, à documenter. Un groupe illisible rend le compte indéterminé.',
    conclusions: { risk: 'Une politique active imposant la MFA l’exclut ou ne le vise pas.', pass: 'Tous les comptes évaluables sont visés par au moins une politique active.', unknown: 'Un groupe cité par une politique n’a pas pu être lu.' },
    evaluate: (ctx) => {
      const posture = ctx.connection?.posture ?? {};
      if (posture.securityDefaultsEnabled === true) return verdict();
      const enforced = (posture.policies ?? []).filter((p) => p.state === 'enabled' && p.requiresMfa);
      if (enforced.length === 0) return verdict(); // ENTRA_CA_NO_MFA_POLICY reports the whole tenant.
      const hits: Hit[] = [];
      const undetermined: string[] = [];
      for (const identity of enabledPeople(ctx)) {
        const privileges = ctx.privilegesOf(identity.id);
        if (privileges.length === 0) continue;
        const coverage = personPolicyCoverage(identity.sourceObjectId, privileges.map((p) => p.privilegeKey), posture, identity.kind === 'GUEST');
        if (coverage.state === 'UNDETERMINED') undetermined.push(identity.id);
        if (coverage.state === 'EXCLUDED') hits.push(accountHit(identity, { roles: roleNames(privileges), coverage: 'EXCLUDED', excludedBy: coverage.excludedBy }, 'HIGH'));
        if (coverage.state === 'NOT_TARGETED') hits.push(accountHit(identity, { roles: roleNames(privileges), coverage: 'NOT_TARGETED' }, 'MEDIUM'));
      }
      return verdict(hits, undetermined);
    },
  },
  {
    id: 'ENTRA_CA_NO_MFA_POLICY', version: 1, environment: 'ENTRA', category: 'MFA', severity: 'HIGH', recommendation: 'ENFORCE_MFA_POLICY',
    name: 'Aucune politique n’impose la MFA à tous',
    description: 'Ni paramètres de sécurité par défaut, ni politique d’accès conditionnel active imposant la MFA à tous les utilisateurs sur toutes les applications.',
    rationale: 'Sans exigence, la MFA enregistrée peut ne jamais être demandée.',
    requires: ['caPolicies', 'securityDefaults'],
    limits: 'Une politique visant tout le monde peut encore comporter des exclusions. Les méthodes par utilisateur (MFA « héritée ») ne sont pas lues. L’accès conditionnel requiert une licence Entra ID P1.',
    conclusions: { risk: 'Politiques absentes, désactivées, en mode rapport ou partielles.', pass: 'Une exigence générale est configurée (ce qui ne prouve pas la couverture de chaque compte).', unknown: 'Politiques illisibles.' },
    evaluate: (ctx) => {
      const posture = ctx.connection?.posture ?? {};
      const state = tenantPolicyPosture(posture);
      if (state === 'SECURITY_DEFAULTS' || state === 'ALL_USERS_ALL_APPS' || state === 'NOT_VERIFIABLE') return verdict();
      const names = (posture.policies ?? []).filter((p) => p.requiresMfa).map((p) => ({ name: p.name, state: p.state })).slice(0, 20);
      return verdict([scopeHit(ctx, 'tenant', { policyPosture: state, mfaPolicies: names }, state === 'PARTIAL' ? 'MEDIUM' : 'HIGH')]);
    },
  },
  {
    id: 'ENTRA_PRIV_GUEST', version: 1, environment: 'ENTRA', category: 'PRIVILEGE', severity: 'HIGH', recommendation: 'REMOVE_GUEST_PRIVILEGES',
    name: 'Comptes invités avec un rôle privilégié',
    description: 'Compte invité détenant un rôle d’annuaire sensible.',
    rationale: 'La sécurité de ce compte dépend d’une organisation extérieure.',
    requires: ['users', 'roles'],
    limits: 'Porte sur les rôles intégrés suivis par Humely.',
    conclusions: { risk: 'userType = Guest et rôle observé.', pass: 'Aucun invité ne détient un rôle suivi.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(peopleAccounts(ctx).filter((i) => i.kind === 'GUEST' && ctx.privilegesOf(i.id).length > 0).map((i) => {
      const privileges = ctx.privilegesOf(i.id);
      return accountHit(i, { roles: roleNames(privileges), enabled: i.enabled }, topTier(privileges) === 0 ? 'CRITICAL' : 'HIGH');
    })),
  },
  {
    id: 'ENTRA_PRIV_DISABLED', version: 1, environment: 'ENTRA', category: 'PRIVILEGE', severity: 'LOW', family: 'DISABLED_PRIVILEGED', recommendation: 'CLEAN_DISABLED_PRIVILEGED',
    name: 'Comptes désactivés conservant un rôle privilégié',
    description: 'Compte désactivé à qui un rôle sensible reste attribué.',
    rationale: 'Sa réactivation, volontaire ou non, redonne immédiatement le privilège.',
    requires: ['users', 'roles'],
    limits: 'Porte sur les rôles intégrés suivis par Humely.',
    conclusions: { risk: 'accountEnabled = false et rôle observé.', pass: 'Aucun compte désactivé ne conserve un rôle suivi.', unknown: 'État du compte non fourni.' },
    evaluate: (ctx) => verdict(peopleAccounts(ctx).filter((i) => i.enabled === false && ctx.privilegesOf(i.id).length > 0).map((i) => accountHit(i, { roles: roleNames(ctx.privilegesOf(i.id)), enabled: false }))),
  },
  {
    id: 'ENTRA_PRIV_INACTIVE', version: 1, environment: 'ENTRA', category: 'PRIVILEGE', severity: 'HIGH', family: 'INACTIVE_PRIVILEGED', recommendation: 'REVIEW_INACTIVE_PRIVILEGED',
    name: 'Comptes privilégiés sans activité récente',
    description: 'Compte privilégié actif dont la dernière connexion connue dépasse le seuil d’inactivité.',
    rationale: 'Un privilège inutilisé n’a pas de raison d’être, et son usage anormal passe inaperçu. Peut être un compte de secours légitime, à documenter.',
    requires: ['users', 'roles', 'signIn'],
    limits: 'Repose sur signInActivity (licence Entra ID P1 requise). Une absence de date ne prouve pas l’absence de connexion.',
    conclusions: { risk: 'Dernière connexion antérieure au seuil.', pass: 'Tous les comptes privilégiés évaluables ont une activité récente.', unknown: 'Aucune date disponible.' },
    evaluate: (ctx) => {
      const hits: Hit[] = [];
      const undetermined: string[] = [];
      for (const identity of enabledPeople(ctx)) {
        const privileges = ctx.privilegesOf(identity.id);
        if (privileges.length === 0) continue;
        if (identity.lastActivityAt === null) undetermined.push(identity.id);
        else if (inactiveSince(identity, ctx.thresholds.inactivityDays, ctx.now)) hits.push(accountHit(identity, { roles: roleNames(privileges), lastActivityAt: isDate(identity.lastActivityAt), inactiveDays: daysSince(identity.lastActivityAt, ctx.now), thresholdDays: ctx.thresholds.inactivityDays }));
      }
      return verdict(hits, undetermined);
    },
  },
  {
    id: 'ENTRA_PRIV_PERMANENT', version: 1, environment: 'ENTRA', category: 'PRIVILEGE', severity: 'MEDIUM', recommendation: 'USE_ELIGIBLE_ROLES',
    name: 'Rôles de niveau 0 attribués en permanence',
    description: 'Rôle de niveau 0 actif en permanence, alors que l’annuaire permet une attribution éligible.',
    rationale: 'Un privilège activé à la demande réduit la fenêtre pendant laquelle un compte volé est dangereux. Un compte de secours peut légitimement faire exception.',
    requires: ['users', 'roles', 'roleSchedules'],
    limits: 'Les planifications de rôle requièrent généralement Entra ID P2 : sans elles, le contrôle est non vérifiable.',
    conclusions: { risk: 'assignmentType = Assigned sans date de fin.', pass: 'Aucun rôle de niveau 0 permanent observé.', unknown: 'Planifications illisibles.' },
    evaluate: (ctx) => verdict(peopleAccounts(ctx).flatMap((i) => {
      const permanent = ctx.privilegesOf(i.id).filter((p) => p.tier === 0 && p.assignment === 'PERMANENT');
      return permanent.length > 0 ? [accountHit(i, { roles: roleNames(permanent) })] : [];
    })),
  },
  {
    id: 'ENTRA_TOO_MANY_GLOBAL_ADMINS', version: 1, environment: 'ENTRA', category: 'PRIVILEGE', severity: 'MEDIUM', recommendation: 'REDUCE_GLOBAL_ADMINS',
    name: 'Trop d’administrateurs généraux',
    description: `Plus de ${GLOBAL_ADMIN_LIMIT} comptes détiennent le rôle Global Administrator, seuil recommandé par Microsoft.`,
    rationale: 'Chaque compte de ce niveau est une prise de contrôle complète possible.',
    requires: ['roles'],
    limits: 'Compte les comptes personnes, actifs ou éligibles.',
    conclusions: { risk: `Plus de ${GLOBAL_ADMIN_LIMIT} détenteurs.`, pass: `${GLOBAL_ADMIN_LIMIT} détenteurs ou moins.`, unknown: 'Sans objet.' },
    evaluate: (ctx) => {
      const holders = new Set(ctx.privileges.filter((p) => p.privilegeKey === GLOBAL_ADMINISTRATOR_ROLE && ctx.allIdentities.get(p.identityId)?.kind !== 'SERVICE_PRINCIPAL').map((p) => p.identityId));
      return verdict(holders.size > GLOBAL_ADMIN_LIMIT ? [scopeHit(ctx, 'global-admins', { holders: holders.size, limit: GLOBAL_ADMIN_LIMIT })] : []);
    },
  },
  {
    id: 'ENTRA_INACTIVE', version: 1, environment: 'ENTRA', category: 'HYGIENE', severity: 'MEDIUM', family: 'INACTIVE', recommendation: 'DISABLE_INACTIVE_ACCOUNTS',
    name: 'Comptes cloud inactifs',
    description: 'Compte actif non privilégié dont la dernière connexion connue dépasse le seuil d’inactivité.',
    rationale: 'Un compte oublié garde ses accès, et sa compromission reste longtemps invisible.',
    requires: ['users', 'signIn'],
    limits: 'Repose sur signInActivity (licence Entra ID P1 requise). Une absence de date ne prouve pas l’absence de connexion.',
    conclusions: { risk: 'Dernière connexion antérieure au seuil.', pass: 'Tous les comptes évaluables ont une activité récente.', unknown: 'Aucune date disponible.' },
    evaluate: (ctx) => {
      const scope = enabledPeople(ctx).filter((i) => ctx.privilegesOf(i.id).length === 0);
      return verdict(
        scope.filter((i) => inactiveSince(i, ctx.thresholds.inactivityDays, ctx.now)).map((i) => accountHit(i, { lastActivityAt: isDate(i.lastActivityAt), inactiveDays: daysSince(i.lastActivityAt as Date, ctx.now), thresholdDays: ctx.thresholds.inactivityDays })),
        scope.filter((i) => i.lastActivityAt === null).map((i) => i.id),
      );
    },
  },

  {
    id: 'AD_MFA_NOT_VERIFIABLE', version: 1, environment: 'AD', category: 'MFA', severity: 'INFO', neverVerifiable: true, recommendation: 'DOCUMENT_ONPREM_MFA',
    name: 'MFA des comptes Active Directory',
    description: 'Active Directory ne sait pas si une MFA est imposée : elle peut l’être par un VPN, un serveur RADIUS, un fournisseur d’identité ou une solution d’accès distant.',
    rationale: 'Conclure quoi que ce soit à partir des attributs AD serait faux dans les deux sens.',
    requires: ['adUsers'],
    limits: 'Aucune source de preuve externe n’est encore intégrée. Ni l’absence d’attribut ni l’appartenance à un groupe ne sont interprétées.',
    conclusions: { risk: 'Sans objet.', pass: 'Sans objet.', unknown: 'Toujours : la source ne permet pas de conclure.' },
    evaluate: () => verdict(),
  },
  {
    id: 'AD_PRIV_NESTED', version: 1, environment: 'AD', category: 'PRIVILEGE', severity: 'MEDIUM', recommendation: 'FLATTEN_PRIVILEGED_GROUPS',
    name: 'Privilèges de niveau 0 obtenus par imbrication',
    description: 'Compte membre d’un groupe sensible à travers un ou plusieurs groupes intermédiaires.',
    rationale: 'Ces droits sont invisibles dans la liste des membres directs, et quiconque gère le groupe intermédiaire les accorde.',
    requires: ['adUsers', 'adGroups'],
    limits: 'Limité au domaine collecté : un membre d’un autre domaine ou d’une autre forêt est compté mais non résolu.',
    conclusions: { risk: 'Chemin d’imbrication observé.', pass: 'Aucun privilège de niveau 0 obtenu par imbrication dans le domaine collecté.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.flatMap((i) => {
      const nested = ctx.privilegesOf(i.id).filter((p) => p.assignment === 'NESTED' && p.tier === 0);
      return nested.length > 0 ? [accountHit(i, { groups: nested.map((p) => ({ group: p.name, via: p.via })) })] : [];
    })),
  },
  {
    id: 'AD_PRIV_DISABLED', version: 1, environment: 'AD', category: 'PRIVILEGE', severity: 'MEDIUM', family: 'DISABLED_PRIVILEGED', recommendation: 'CLEAN_DISABLED_PRIVILEGED',
    name: 'Comptes désactivés dans des groupes sensibles',
    description: 'Compte désactivé encore membre, directement ou non, d’un groupe sensible.',
    rationale: 'Sa réactivation redonne immédiatement le privilège.',
    requires: ['adUsers', 'adGroups'],
    limits: 'Limité au domaine collecté.',
    conclusions: { risk: 'userAccountControl désactivé et appartenance observée.', pass: 'Aucun compte désactivé dans un groupe sensible du domaine collecté.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.enabled === false && ctx.privilegesOf(i.id).length > 0).map((i) => accountHit(i, { groups: roleNames(ctx.privilegesOf(i.id)), enabled: false }))),
  },
  {
    id: 'AD_PRIV_INACTIVE', version: 1, environment: 'AD', category: 'PRIVILEGE', severity: 'HIGH', family: 'INACTIVE_PRIVILEGED', recommendation: 'REVIEW_INACTIVE_PRIVILEGED',
    name: 'Comptes privilégiés AD sans activité récente observable',
    description: 'Compte actif membre d’un groupe sensible dont lastLogonTimestamp dépasse le seuil (élargi de 14 jours).',
    rationale: 'Un privilège inutilisé n’a pas de raison d’être.',
    requires: ['adUsers', 'adGroups'],
    limits: 'lastLogonTimestamp est répliqué avec un retard pouvant atteindre 14 jours et ne couvre pas tous les types d’authentification : c’est un indice, pas la preuve de la dernière authentification.',
    conclusions: { risk: 'Date antérieure au seuil élargi.', pass: 'Tous les comptes évaluables ont une activité observable récente.', unknown: 'Attribut vide : le compte peut ne s’être jamais connecté, ou la date n’être pas répliquée.' },
    evaluate: (ctx) => {
      const hits: Hit[] = [];
      const undetermined: string[] = [];
      for (const identity of ctx.identities.filter((i) => i.enabled === true && ctx.privilegesOf(i.id).length > 0)) {
        if (identity.lastActivityAt === null) undetermined.push(identity.id);
        else if (inactiveSince(identity, adMarginDays(ctx.thresholds), ctx.now)) hits.push(accountHit(identity, { groups: roleNames(ctx.privilegesOf(identity.id)), lastLogonTimestamp: isDate(identity.lastActivityAt), thresholdDays: adMarginDays(ctx.thresholds), precision: 'APPROXIMATE' }));
      }
      return verdict(hits, undetermined);
    },
  },
  {
    id: 'AD_PRIV_NEW_MEMBER', version: 1, environment: 'AD', category: 'PRIVILEGE', severity: 'HIGH', recommendation: 'REVIEW_NEW_PRIVILEGES',
    name: 'Membres inattendus : nouveaux dans un groupe sensible',
    description: `Compte apparu dans un groupe sensible depuis la première collecte complète, dans les ${RECENT_PRIVILEGE_DAYS} derniers jours.`,
    rationale: 'Humely ne peut pas savoir qui devrait être administrateur : il signale ce qui a changé, à confirmer par une personne.',
    requires: ['adUsers', 'adGroups'],
    limits: 'La première collecte sert de référence : un membre déjà présent n’est pas signalé. Une arrivée légitime est aussi signalée.',
    conclusions: { risk: 'Appartenance absente de la référence.', pass: 'Aucun changement récent depuis la référence.', unknown: 'Pas encore de référence.' },
    evaluate: (ctx) => {
      const baseline = ctx.connection?.baselineAt;
      if (!baseline) return verdict();
      return verdict(ctx.identities.flatMap((i) => {
        const fresh = ctx.privilegesOf(i.id).filter((p) => p.firstSeenAt.getTime() > baseline.getTime() && ctx.now.getTime() - p.firstSeenAt.getTime() <= RECENT_PRIVILEGE_DAYS * DAY_MS);
        return fresh.length > 0 ? [accountHit(i, { groups: fresh.map((p) => ({ group: p.name, firstSeenAt: p.firstSeenAt.toISOString() })) }, topTier(fresh) === 0 ? 'HIGH' : 'MEDIUM')] : [];
      }));
    },
  },
  {
    id: 'AD_PRIV_PASSWORD_NEVER_EXPIRES', version: 1, environment: 'AD', category: 'PRIVILEGE', severity: 'MEDIUM', recommendation: 'ROTATE_PRIVILEGED_PASSWORDS',
    name: 'Comptes privilégiés dont le mot de passe n’expire jamais',
    description: 'Compte actif membre d’un groupe sensible portant l’indicateur « le mot de passe n’expire jamais ».',
    rationale: 'Sans renouvellement organisé, un mot de passe compromis reste valide indéfiniment.',
    requires: ['adUsers', 'adGroups'],
    limits: 'L’indicateur ne dit pas si un renouvellement manuel existe : la date du dernier changement figure dans la preuve. Aucun mot de passe n’est lu.',
    conclusions: { risk: 'Indicateur présent.', pass: 'Aucun compte privilégié actif ne le porte.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.enabled === true && i.signals.passwordNeverExpires && ctx.privilegesOf(i.id).length > 0).map((i) => accountHit(i, { groups: roleNames(ctx.privilegesOf(i.id)), passwordLastSetAt: i.signals.passwordLastSetAt ?? null }))),
  },
  {
    id: 'AD_PASSWORD_NOT_REQUIRED', version: 1, environment: 'AD', category: 'HYGIENE', severity: 'HIGH', recommendation: 'FIX_AD_ACCOUNT_FLAGS',
    name: 'Comptes pouvant avoir un mot de passe vide',
    description: 'Compte actif portant l’indicateur PASSWD_NOTREQD.',
    rationale: 'Il autorise un mot de passe vide, quelle que soit la stratégie du domaine.',
    requires: ['adUsers'],
    limits: 'L’indicateur ne prouve pas que le mot de passe est vide : il prouve que rien ne l’interdit.',
    conclusions: { risk: 'Indicateur présent.', pass: 'Aucun compte actif ne le porte.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.enabled === true && i.signals.passwordNotRequired).map((i) => accountHit(i, { flag: 'PASSWD_NOTREQD' }))),
  },
  {
    id: 'AD_UNCONSTRAINED_DELEGATION', version: 1, environment: 'AD', category: 'HYGIENE', severity: 'HIGH', recommendation: 'FIX_AD_DELEGATION',
    name: 'Comptes avec délégation non contrainte',
    description: 'Compte utilisateur actif de confiance pour la délégation vers n’importe quel service.',
    rationale: 'Sa compromission permet de se faire passer pour quiconque s’y authentifie.',
    requires: ['adUsers'],
    limits: 'Seuls les comptes utilisateurs sont collectés : les ordinateurs, dont les contrôleurs de domaine, ne sont pas évalués.',
    conclusions: { risk: 'Indicateur TRUSTED_FOR_DELEGATION présent.', pass: 'Aucun compte utilisateur actif ne le porte.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.enabled === true && i.signals.unconstrainedDelegation).map((i) => accountHit(i, { flag: 'TRUSTED_FOR_DELEGATION' }))),
  },
  {
    id: 'AD_PREAUTH_DISABLED', version: 1, environment: 'AD', category: 'HYGIENE', severity: 'HIGH', recommendation: 'FIX_AD_ACCOUNT_FLAGS',
    name: 'Comptes sans pré-authentification Kerberos',
    description: 'Compte actif portant l’indicateur DONT_REQ_PREAUTH.',
    rationale: 'N’importe qui sur le réseau peut demander de quoi tenter de casser son mot de passe hors ligne (AS-REP roasting).',
    requires: ['adUsers'],
    limits: 'Certains équipements anciens l’exigent : à vérifier avant correction.',
    conclusions: { risk: 'Indicateur présent.', pass: 'Aucun compte actif ne le porte.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.enabled === true && i.signals.preAuthNotRequired).map((i) => accountHit(i, { flag: 'DONT_REQ_PREAUTH' }))),
  },
  {
    id: 'AD_SERVICE_ACCOUNT_REVIEW', version: 1, environment: 'AD', category: 'HYGIENE', severity: 'LOW', recommendation: 'REVIEW_SERVICE_ACCOUNTS',
    name: 'Comptes de service suspectés, à examiner',
    description: 'Compte utilisateur actif avec un SPN : probablement un compte de service, sans certitude. Privilégié, il est prioritaire.',
    rationale: 'Son mot de passe peut être attaqué hors ligne (Kerberoasting) et son propriétaire est souvent oublié.',
    requires: ['adUsers', 'adGroups'],
    limits: 'Un SPN suggère un compte de service sans le prouver. Les comptes de service gérés (gMSA) sont les seuls comptés comme certains et ne sont pas signalés ici.',
    conclusions: { risk: 'SPN observé sur un compte de type utilisateur.', pass: 'Aucun compte de ce type.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.enabled === true && i.serviceAccount === 'SUSPECTED').map((i) => {
      const privileges = ctx.privilegesOf(i.id);
      return accountHit(i, { certainty: 'SUSPECTED', hasSpn: true, groups: roleNames(privileges) }, privileges.length > 0 ? 'HIGH' : 'LOW');
    })),
  },
  {
    id: 'AD_INACTIVE', version: 1, environment: 'AD', category: 'HYGIENE', severity: 'MEDIUM', family: 'INACTIVE', recommendation: 'DISABLE_INACTIVE_ACCOUNTS',
    name: 'Comptes AD inactifs',
    description: 'Compte actif non privilégié dont lastLogonTimestamp dépasse le seuil (élargi de 14 jours).',
    rationale: 'Un compte oublié garde ses accès, et sa compromission reste longtemps invisible.',
    requires: ['adUsers', 'adGroups'],
    limits: 'lastLogonTimestamp est répliqué avec un retard pouvant atteindre 14 jours : c’est un indice, pas la preuve de la dernière authentification. Les comptes gérés (gMSA) sont exclus.',
    conclusions: { risk: 'Date antérieure au seuil élargi.', pass: 'Tous les comptes évaluables ont une activité observable récente.', unknown: 'Attribut vide.' },
    evaluate: (ctx) => {
      const scope = ctx.identities.filter((i) => i.enabled === true && i.serviceAccount !== 'CONFIRMED' && ctx.privilegesOf(i.id).length === 0);
      return verdict(
        scope.filter((i) => inactiveSince(i, adMarginDays(ctx.thresholds), ctx.now)).map((i) => accountHit(i, { lastLogonTimestamp: isDate(i.lastActivityAt), thresholdDays: adMarginDays(ctx.thresholds), precision: 'APPROXIMATE' })),
        scope.filter((i) => i.lastActivityAt === null).map((i) => i.id),
      );
    },
  },

  {
    id: 'HYBRID_UNCORRELATED', version: 1, environment: 'HYBRID', category: 'HYBRID', severity: 'LOW', recommendation: 'REVIEW_HYBRID_IDENTITIES',
    name: 'Comptes synchronisés sans compte local retrouvé',
    description: 'Compte cloud déclaré synchronisé depuis un domaine collecté, sans compte AD correspondant.',
    rationale: 'Le compte local a pu être supprimé alors que le compte cloud reste utilisable, ou sortir du périmètre de collecte.',
    requires: ['users', 'adUsers'],
    limits: 'Un compte dont le domaine n’est pas collecté n’est pas signalé : il est hors périmètre, pas incohérent.',
    conclusions: { risk: 'Aucun identifiant ne relie le compte à un compte local.', pass: 'Tous les comptes synchronisés du domaine collecté sont retrouvés ou examinés.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.uncorrelatedCloud.flatMap((id) => {
      const identity = ctx.allIdentities.get(id);
      return identity ? [{ ...accountHit(identity, { onPremDomain: identity.onPremDomain }), connectionId: null, subjectScope: 'HYBRID' as const }] : [];
    })),
  },
  {
    id: 'HYBRID_AMBIGUOUS', version: 1, environment: 'HYBRID', category: 'HYBRID', severity: 'MEDIUM', recommendation: 'REVIEW_HYBRID_IDENTITIES',
    name: 'Corrélations ambiguës',
    description: 'Plusieurs candidats, ou des identifiants qui se contredisent, pour un même compte cloud. Rien n’est fusionné.',
    rationale: 'Un constat appliqué à la mauvaise personne serait pire qu’un constat manquant.',
    requires: ['users', 'adUsers'],
    limits: 'Seule une décision d’un administrateur lève l’ambiguïté.',
    conclusions: { risk: 'Corrélation classée ambiguë.', pass: 'Aucune corrélation ambiguë.', unknown: 'Sans objet.' },
    evaluate: (ctx) => {
      const byCloud = new Map<string, Correlation[]>();
      for (const pair of ctx.correlations.filter((c) => c.status === 'AMBIGUOUS')) byCloud.set(pair.cloudIdentityId, [...(byCloud.get(pair.cloudIdentityId) ?? []), pair]);
      return verdict([...byCloud.entries()].flatMap(([id, pairs]) => {
        const identity = ctx.allIdentities.get(id);
        return identity ? [{ ...accountHit(identity, { candidates: pairs.length, reason: pairs[0].method }), connectionId: null, subjectScope: 'HYBRID' as const }] : [];
      }));
    },
  },
  {
    id: 'HYBRID_STATE_MISMATCH', version: 1, environment: 'HYBRID', category: 'HYBRID', severity: 'HIGH', recommendation: 'REVIEW_HYBRID_IDENTITIES',
    name: 'Compte désactivé en local mais actif dans le cloud',
    description: 'Deux comptes reliés de façon confirmée dont l’état diverge : désactivé dans AD, actif dans Entra.',
    rationale: 'La personne que l’on pense avoir bloquée garde ses accès Microsoft 365.',
    requires: ['users', 'adUsers'],
    limits: 'Peut être transitoire entre deux cycles de synchronisation Microsoft.',
    conclusions: { risk: 'États divergents sur une corrélation confirmée.', pass: 'Aucune divergence sur les corrélations confirmées.', unknown: 'État non fourni par une des sources.' },
    evaluate: (ctx) => {
      const hits: Hit[] = [];
      const undetermined: string[] = [];
      for (const pair of ctx.correlations.filter((c) => c.status === 'CONFIRMED')) {
        const cloud = ctx.allIdentities.get(pair.cloudIdentityId);
        const local = ctx.allIdentities.get(pair.localIdentityId);
        if (!cloud || !local) continue;
        if (cloud.enabled === null || local.enabled === null) undetermined.push(cloud.id);
        else if (local.enabled === false && cloud.enabled === true) hits.push({ ...accountHit(cloud, { localAccount: local.accountName, localEnabled: false, cloudEnabled: true }), connectionId: null, subjectScope: 'HYBRID' });
      }
      return verdict(hits, undetermined);
    },
  },
  {
    id: 'HYBRID_PRIV_SYNCED', version: 1, environment: 'HYBRID', category: 'HYBRID', severity: 'HIGH', recommendation: 'CLOUD_ONLY_ADMINS',
    name: 'Rôle de niveau 0 sur un compte synchronisé',
    description: 'Un compte synchronisé depuis AD détient un rôle de niveau 0 dans Entra.',
    rationale: 'Compromettre l’AD local suffit alors à prendre le contrôle du tenant. Microsoft recommande des comptes d’administration uniquement cloud.',
    requires: ['users', 'roles', 'adUsers'],
    limits: 'Repose sur l’attribut onPremisesSyncEnabled déclaré par Microsoft.',
    conclusions: { risk: 'Compte synchronisé et rôle de niveau 0 observé.', pass: 'Aucun rôle de niveau 0 sur un compte synchronisé.', unknown: 'Sans objet.' },
    evaluate: (ctx) => verdict(ctx.identities.filter((i) => i.source === 'ENTRA' && i.syncedFromOnPrem === true).flatMap((i) => {
      const privileges = ctx.privilegesOf(i.id).filter((p) => p.tier === 0);
      return privileges.length > 0 ? [{ ...accountHit(i, { roles: roleNames(privileges), syncedFromOnPrem: true }), connectionId: null, subjectScope: 'HYBRID' as const }] : [];
    })),
  },

  {
    id: 'SYS_SOURCE_STALE', version: 1, environment: 'ANY', category: 'COLLECTION', severity: 'MEDIUM', aboutCollection: true, recommendation: 'RESTORE_COLLECTION',
    name: 'Source non synchronisée récemment',
    description: 'La dernière collecte réussie de cet environnement dépasse le délai de fraîcheur.',
    rationale: 'Tout ce qui est affiché sur cette source peut ne plus correspondre à la réalité.',
    requires: [],
    limits: 'Porte sur la date de collecte, pas sur le contenu.',
    conclusions: { risk: 'Dernière réussite trop ancienne.', pass: 'Collecte récente.', unknown: 'Jamais collecté.' },
    evaluate: (ctx) => {
      const last = ctx.connection?.lastSuccessAt;
      if (!last) return verdict();
      const hours = Math.floor((ctx.now.getTime() - last.getTime()) / 3_600_000);
      return verdict(hours > ctx.thresholds.staleAfterHours ? [scopeHit(ctx, 'freshness', { lastSuccessAt: last.toISOString(), hoursSince: hours, thresholdHours: ctx.thresholds.staleAfterHours })] : []);
    },
  },
  {
    id: 'SYS_DATASET_UNAVAILABLE', version: 1, environment: 'ANY', category: 'COLLECTION', severity: 'LOW', aboutCollection: true, recommendation: 'RESTORE_COLLECTION',
    name: 'Données non collectées',
    description: 'Une partie des données de cet environnement n’a pas pu être lue : autorisation, licence ou erreur.',
    rationale: 'Les contrôles qui en dépendent ne peuvent pas conclure.',
    requires: [],
    limits: 'Indique ce qui manque, pas ce que cela cache.',
    conclusions: { risk: 'Au moins un jeu de données indisponible.', pass: 'Tous les jeux de données ont été lus.', unknown: 'Jamais collecté.' },
    evaluate: (ctx) => {
      const coverage = Object.entries(ctx.connection?.coverage ?? {}).filter(([, c]) => c && c.status !== 'COMPLETE');
      return verdict(coverage.length > 0 ? [scopeHit(ctx, 'datasets', { datasets: coverage.map(([key, c]) => ({ dataset: key, status: c?.status, errorCode: c?.errorCode ?? null })) })] : []);
    },
  },
];

const BY_ID = new Map(RULES.map((rule) => [rule.id, rule]));
export const ruleById = (id: string) => BY_ID.get(id);
/** `publicRule` removes the only thing a client has no use for. */
export function publicRule(rule: Rule) {
  const { evaluate: _evaluate, ...rest } = rule;
  return rest;
}
