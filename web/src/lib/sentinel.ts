import { AlertOctagon, AlertTriangle, CircleAlert, CircleCheck, CircleDashed, CircleHelp, CircleSlash, Clock, Info, ShieldAlert, ShieldCheck, ShieldQuestion, type LucideIcon } from 'lucide-react';
import { tx } from './i18n';
import type { Agent, EnrollmentKey } from './sentinel-agents';

// Pure module (Vitest-testable). The backend decides what is true; this file only says how to show it. No status here is ever computed from data.

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type ControlStatus = 'RISK' | 'PASS' | 'NOT_VERIFIABLE' | 'INSUFFICIENT_DATA' | 'NOT_RUN' | 'STALE' | 'COLLECTION_ERROR';
export type FindingState = 'OPEN' | 'RESOLVED' | 'NOT_VERIFIABLE';
export type MfaStatus = 'REGISTERED' | 'NOT_REGISTERED' | 'UNKNOWN' | 'NOT_VERIFIABLE';
export type Posture = 'NOT_CONNECTED' | 'NO_DATA' | 'ACTION_REQUIRED' | 'ATTENTION_NEEDED' | 'INCOMPLETE' | 'NO_MAJOR_RISK_DETECTED';
export type RunStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
export type DatasetStatus = 'COMPLETE' | 'PARTIAL' | 'DENIED' | 'LICENSE_REQUIRED' | 'ERROR' | 'NOT_COLLECTED';
export type CorrelationStatus = 'CONFIRMED' | 'PROBABLE' | 'AMBIGUOUS' | 'REJECTED';
export type RecommendationStatus = 'OPEN' | 'IN_PROGRESS' | 'DECLARED_DONE' | 'RISK_ACCEPTED';
export type PolicyPosture = 'SECURITY_DEFAULTS' | 'ALL_USERS_ALL_APPS' | 'PARTIAL' | 'REPORT_ONLY' | 'DISABLED_ONLY' | 'NONE' | 'NOT_VERIFIABLE';

type Meta = { label: string; icon: LucideIcon; chip: string };
const TONE = {
  rose: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-700/40 dark:text-slate-300 dark:ring-slate-600',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
};

export const SEVERITY_META: Record<Severity, Meta> = {
  CRITICAL: { label: 'Critique', icon: AlertOctagon, chip: TONE.rose },
  HIGH: { label: 'Élevée', icon: AlertTriangle, chip: TONE.orange },
  MEDIUM: { label: 'Moyenne', icon: CircleAlert, chip: TONE.amber },
  LOW: { label: 'Faible', icon: Info, chip: TONE.sky },
  INFO: { label: 'Information', icon: Info, chip: TONE.slate },
};
export const SEVERITIES: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];

/** "Contrôle satisfaisant" says what was checked, on what was collected: it is not a certificate of security. */
export const CONTROL_META: Record<ControlStatus, Meta & { help: string }> = {
  RISK: { label: 'Risque détecté', icon: ShieldAlert, chip: TONE.rose, help: 'Le contrôle a observé au moins un cas.' },
  PASS: { label: 'Contrôle satisfaisant', icon: ShieldCheck, chip: TONE.emerald, help: 'Aucun cas observé sur des données complètes et récentes. Cela ne prouve pas l’absence de tout risque.' },
  NOT_VERIFIABLE: { label: 'Non vérifiable', icon: ShieldQuestion, chip: TONE.slate, help: 'La source, une permission ou une licence ne permet pas de conclure.' },
  INSUFFICIENT_DATA: { label: 'Données insuffisantes', icon: CircleHelp, chip: TONE.amber, help: 'Une partie de la population n’a pas pu être évaluée.' },
  NOT_RUN: { label: 'Non exécuté', icon: CircleDashed, chip: TONE.slate, help: 'Les données nécessaires n’ont pas encore été collectées.' },
  STALE: { label: 'Source obsolète', icon: Clock, chip: TONE.amber, help: 'Les données datent de trop longtemps pour conclure.' },
  COLLECTION_ERROR: { label: 'Erreur de collecte', icon: CircleSlash, chip: TONE.orange, help: 'La dernière collecte a échoué : rien ne peut en être déduit.' },
};

export const FINDING_STATE_META: Record<FindingState, Meta> = {
  OPEN: { label: 'Ouvert', icon: CircleAlert, chip: TONE.orange },
  RESOLVED: { label: 'Résolu', icon: CircleCheck, chip: TONE.emerald },
  NOT_VERIFIABLE: { label: 'Non vérifiable', icon: ShieldQuestion, chip: TONE.slate },
};
export const TREND_LABEL: Record<string, string> = { NEW: 'Nouveau', STILL_PRESENT: 'Toujours présent', REOPENED: 'Réapparu', RESOLVED: 'Résolu', NOT_VERIFIABLE: 'Devenu non vérifiable' };
export const EVENT_LABEL: Record<string, string> = { DETECTED: 'Détecté', RESOLVED: 'Résolu', REOPENED: 'Réapparu', NOT_VERIFIABLE: 'Devenu non vérifiable', VERIFIABLE_AGAIN: 'De nouveau vérifiable, toujours présent', SEVERITY_CHANGED: 'Sévérité modifiée' };

export const MFA_META: Record<MfaStatus, Meta & { help: string }> = {
  REGISTERED: { label: 'Méthode enregistrée', icon: ShieldCheck, chip: TONE.emerald, help: 'Une méthode existe. Cela ne prouve pas qu’elle est exigée à chaque connexion.' },
  NOT_REGISTERED: { label: 'Aucune méthode', icon: ShieldAlert, chip: TONE.rose, help: 'Microsoft indique qu’aucune méthode MFA n’est enregistrée.' },
  UNKNOWN: { label: 'Inconnu', icon: CircleHelp, chip: TONE.amber, help: 'Absent du rapport Microsoft (comptes désactivés notamment).' },
  NOT_VERIFIABLE: { label: 'Non vérifiable', icon: ShieldQuestion, chip: TONE.slate, help: 'La source ne permet pas de le savoir : la MFA peut être imposée par un VPN, un RADIUS ou un fournisseur d’identité.' },
};

export const POSTURE_META: Record<Posture, { title: string; text: string; icon: LucideIcon; tone: string }> = {
  NOT_CONNECTED: { title: 'Aucun environnement connecté', text: 'Connectez Microsoft 365 ou Active Directory pour obtenir une première analyse.', icon: CircleDashed, tone: 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200' },
  NO_DATA: { title: 'Aucune donnée collectée pour l’instant', text: 'Aucune collecte n’a abouti : rien ne peut encore être dit de vos identités.', icon: CircleDashed, tone: 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200' },
  ACTION_REQUIRED: { title: 'Action requise', text: 'Au moins un constat critique est ouvert.', icon: AlertOctagon, tone: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200' },
  ATTENTION_NEEDED: { title: 'À traiter', text: 'Des constats de sévérité élevée sont ouverts.', icon: AlertTriangle, tone: 'border-orange-200 bg-orange-50 text-orange-900 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200' },
  INCOMPLETE: { title: 'Analyse incomplète', text: 'Aucun constat majeur, mais une partie des contrôles n’a pas pu conclure : ce n’est pas une preuve de sécurité.', icon: CircleHelp, tone: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200' },
  NO_MAJOR_RISK_DETECTED: { title: 'Aucun risque majeur détecté', text: 'Sur les contrôles exécutés et les données collectées. Cela ne garantit pas l’absence de risque.', icon: ShieldCheck, tone: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' },
};

export const POLICY_LABEL: Record<PolicyPosture, string> = {
  SECURITY_DEFAULTS: 'Paramètres de sécurité par défaut activés',
  ALL_USERS_ALL_APPS: 'Politique active visant tous les utilisateurs et toutes les applications',
  PARTIAL: 'Politiques actives, mais partielles',
  REPORT_ONLY: 'Politiques en mode rapport uniquement : rien n’est imposé',
  DISABLED_ONLY: 'Politiques désactivées : rien n’est imposé',
  NONE: 'Aucune politique n’impose la MFA',
  NOT_VERIFIABLE: 'Non vérifiable (permission ou licence)',
};

export const RUN_META: Record<RunStatus, Meta> = {
  QUEUED: { label: 'En attente', icon: Clock, chip: TONE.violet },
  RUNNING: { label: 'En cours', icon: Clock, chip: TONE.violet },
  SUCCEEDED: { label: 'Terminée', icon: CircleCheck, chip: TONE.emerald },
  PARTIAL: { label: 'Partielle', icon: CircleHelp, chip: TONE.amber },
  FAILED: { label: 'Échouée', icon: CircleSlash, chip: TONE.rose },
};
export const DATASET_META: Record<DatasetStatus, { label: string; chip: string }> = {
  COMPLETE: { label: 'Complet', chip: TONE.emerald },
  PARTIAL: { label: 'Partiel', chip: TONE.amber },
  DENIED: { label: 'Permission manquante', chip: TONE.orange },
  LICENSE_REQUIRED: { label: 'Licence requise', chip: TONE.slate },
  ERROR: { label: 'Erreur', chip: TONE.rose },
  NOT_COLLECTED: { label: 'Non collecté', chip: TONE.slate },
};
export const DATASET_LABEL: Record<string, string> = { users: 'Comptes', mfaRegistration: 'Méthodes MFA enregistrées', signIn: 'Dernières connexions', roles: 'Rôles d’annuaire', roleSchedules: 'Rôles permanents et éligibles', caPolicies: 'Accès conditionnel', securityDefaults: 'Sécurité par défaut', caGroups: 'Groupes des politiques', adUsers: 'Comptes AD', adGroups: 'Groupes sensibles AD' };
export const CORRELATION_META: Record<CorrelationStatus, Meta & { help: string }> = {
  CONFIRMED: { label: 'Confirmée', icon: CircleCheck, chip: TONE.emerald, help: 'Un identifiant technique de synchronisation relie les deux comptes, ou un administrateur l’a décidé.' },
  PROBABLE: { label: 'Probable', icon: CircleHelp, chip: TONE.sky, help: 'Même UPN sur un compte synchronisé. Les deux comptes restent séparés.' },
  AMBIGUOUS: { label: 'Ambiguë', icon: AlertTriangle, chip: TONE.amber, help: 'Plusieurs candidats, ou des identifiants contradictoires. Rien n’est fusionné.' },
  REJECTED: { label: 'Rejetée', icon: CircleSlash, chip: TONE.slate, help: 'Un administrateur a écarté ce rapprochement.' },
};
export const CORRELATION_METHOD: Record<string, string> = { SOURCE_ANCHOR: 'Ancre de synchronisation', SID: 'SID', SOURCE_ANCHOR_AND_SID: 'Ancre de synchronisation et SID', CONFLICTING_IDENTIFIERS: 'Identifiants contradictoires', SAME_UPN_SYNCED: 'Même UPN, compte synchronisé', SAME_UPN_NOT_SYNCED: 'Même UPN, compte non synchronisé', SAME_UPN_SEVERAL_ACCOUNTS: 'Même UPN sur plusieurs comptes', ADMIN_DECISION: 'Décision d’un administrateur' };
export const RECOMMENDATION_STATUS_LABEL: Record<RecommendationStatus, string> = { OPEN: 'À traiter', IN_PROGRESS: 'En cours', DECLARED_DONE: 'Déclarée traitée', RISK_ACCEPTED: 'Risque accepté' };
export const SCOPE_LABEL: Record<string, string> = { CLOUD: 'Cloud', LOCAL: 'Local', HYBRID: 'Hybride' };
export const KIND_LABEL: Record<string, string> = { USER: 'Utilisateur', GUEST: 'Invité', SERVICE_PRINCIPAL: 'Application', SERVICE_ACCOUNT: 'Compte de service géré' };
export const ASSIGNMENT_LABEL: Record<string, string> = { PERMANENT: 'Permanent', TIME_BOUND: 'Temporaire', ACTIVATED: 'Activé', ELIGIBLE: 'Éligible', ACTIVE_UNKNOWN: 'Actif (durée non vérifiable)', DIRECT: 'Direct', NESTED: 'Imbriqué', PRIMARY_GROUP: 'Groupe principal' };
export const ERROR_MESSAGES: Record<string, string> = {
  NOT_CONFIGURED: 'La connexion Microsoft 365 de Sentinel n’est pas activée sur ce serveur.',
  CONSENT_DENIED: 'L’autorisation a été refusée dans Microsoft : rien n’a été connecté.',
  CONSENT_REQUIRED: 'L’autorisation Microsoft n’existe pas ou a été retirée. Un administrateur doit la redonner.',
  INVALID_STATE: 'Cette tentative de connexion a expiré ou a déjà été utilisée. Relancez-la.',
  STATE_EXPIRED: 'La connexion a pris trop de temps. Relancez-la.',
  INVALID_TENANT: 'L’annuaire qui a répondu n’est pas celui indiqué.',
  TENANT_ALREADY_LINKED: 'Cet annuaire est déjà relié à une autre organisation Humely.',
  ADMIN_SIGN_IN_CANCELLED: 'La connexion d’administrateur a été annulée : rien n’a été connecté.',
  ADMIN_PROOF_FAILED: 'La connexion d’administrateur n’a pas pu être vérifiée pour cet annuaire. Connectez-vous avec un compte de ce tenant, puis relancez.',
  NOT_TENANT_ADMIN: 'Ce compte n’est pas administrateur général ni administrateur de rôle privilégié de cet annuaire : il ne peut pas le connecter.',
  ADMIN_PROOF_UNAVAILABLE: 'Sentinel n’a pas pu vérifier que vous administrez cet annuaire : accordez la permission RoleManagement.Read.Directory, puis relancez.',
  ALREADY_CONNECTED: 'Cet annuaire est déjà connecté à Sentinel.',
  PERMISSION_DENIED: 'L’application n’a pas la permission de lire ces données, ou vos droits ont changé.',
  WRITE_PERMISSION_PRESENT: 'L’application dispose d’une permission d’écriture : Sentinel refuse de l’utiliser. Retirez cette permission.',
  UNEXPECTED_PERMISSION: 'L’application dispose d’une permission que Sentinel ne demande pas : il refuse de l’utiliser. Retirez cette permission dans Entra.',
  UNKNOWN_RETURN: 'La connexion à Microsoft n’a pas abouti : rien n’a été connecté.',
  AGENT_RESTARTED: 'L’agent a relancé une collecte avant d’avoir terminé la précédente : celle-ci est abandonnée.',
  GRAPH_UNAVAILABLE: 'Microsoft 365 est momentanément indisponible. Réessayez dans quelques minutes.',
  RATE_LIMITED: 'Microsoft limite temporairement les demandes. Réessayez plus tard.',
  TIMEOUT: 'Microsoft 365 n’a pas répondu à temps.',
  TENANT_UNAVAILABLE: 'L’annuaire est introuvable ou n’est plus disponible.',
  COLLECTION_FAILED: 'La collecte a échoué de façon inattendue.',
  RUN_TIMED_OUT: 'La collecte n’a jamais rendu de résultat et a été abandonnée.',
  LICENSE_REQUIRED: 'Cette donnée requiert une licence Microsoft que le tenant n’a pas.',
  AD_UNREACHABLE: 'L’agent n’a pas pu joindre l’annuaire.',
  AD_ACCESS_DENIED: 'L’identité de l’agent n’a pas le droit de lire l’annuaire.',
  AD_READ_FAILED: 'La lecture de l’annuaire a échoué.',
  COLLECTOR_FAILED: 'Le collecteur de l’agent a échoué.',
  COLLECTOR_INVALID_OUTPUT: 'Le collecteur de l’agent a produit un résultat illisible.',
  DOMAIN_MISMATCH: 'L’agent a collecté un autre domaine que celui de cette connexion. Rien n’a été importé.',
  AGENT_REVOKED: 'L’agent a été révoqué pendant la collecte.',
  NO_USERS_RECEIVED: 'Aucun compte n’a été reçu.',
  INGESTION_FAILED: 'Les données reçues n’ont pas pu être traitées.',
  ANALYSIS_FAILED: 'Les données sont reçues, mais leur analyse a échoué.',
  CONNECTION_REVOKED: 'La connexion a été déconnectée pendant la collecte.',
  UPLOAD_REFUSED: 'Humely a refusé une partie de l’envoi de l’agent.',
  // Reported by the AD agent itself (last collection error, repeated with each heartbeat until a collection succeeds).
  NETWORK: 'L’agent n’a pas pu joindre Humely pendant la collecte (accès HTTPS sortant, proxy).',
  DNS_FAILURE: 'La machine de l’agent ne résout pas le nom de Humely (DNS).',
  TLS_CERTIFICATE_INVALID: 'La machine de l’agent ne reconnaît pas le certificat de Humely : un proxy d’inspection TLS doit voir son autorité racine installée dans le magasin Windows.',
  AGENT_CLOCK_SKEW: 'L’horloge de la machine de l’agent est décalée de plus de 5 minutes (w32tm /resync).',
  SERVER_ERROR: 'Humely a répondu par une erreur pendant la collecte ; elle sera retentée.',
  COLLECTOR_MISSING: 'Le collecteur de l’agent est absent : réinstallez l’agent.',
  COLLECTOR_TAMPERED: 'Le collecteur installé a été modifié : l’agent refuse de l’exécuter. Réinstallez l’agent.',
  CREDENTIAL_INVALID: 'L’identité locale de l’agent est illisible : réinstallez-le avec un nouveau package.',
  CREDENTIAL_PROTECTION_FAILED: 'La clé de l’agent n’est pas lisible sous son compte d’exécution (DPAPI) : réinstallez-le.',
  CREDENTIAL_FILE_EXPOSED: 'Le fichier d’identité de l’agent est lisible par des groupes larges : l’agent refuse de l’utiliser. Réinstallez-le.',
  AGENT_UNAUTHORIZED: 'Humely a refusé l’identité de l’agent.',
  UNKNOWN: 'Erreur inattendue de l’agent : lancez « HumelySentinelAgent.exe diagnose » sur la machine.',
};
export const errorMessage = (code: string | null | undefined) => (code ? ERROR_MESSAGES[code] ?? `Erreur (${code}).` : '');

/** A missing rate is said to be missing: never 0 %, and never without its population. */
export function rateLabel(rate: number | null): string {
  return rate === null ? 'Non calculable' : `${String(rate).replace('.', ',')} %`;
}

export type ConnectionLike = { syncStatus: string; lastRunStatus: string | null; lastSuccessAt: string | null; stale?: boolean };
export type ConnectionHealth = { label: string; tone: keyof typeof TONE };
export function connectionHealth(c: ConnectionLike): ConnectionHealth {
  if (c.syncStatus === 'QUEUED' || c.syncStatus === 'RUNNING') return { label: tx('Collecte en cours'), tone: 'violet' };
  if (c.lastRunStatus === 'FAILED') return { label: tx('Dernière collecte échouée'), tone: 'rose' };
  if (!c.lastSuccessAt) return { label: tx('Jamais collecté'), tone: 'slate' };
  if (c.stale) return { label: tx('Données obsolètes'), tone: 'amber' };
  if (c.lastRunStatus === 'PARTIAL') return { label: tx('Collecte partielle'), tone: 'amber' };
  return { label: tx('À jour'), tone: 'emerald' };
}
export const toneChip = (tone: keyof typeof TONE) => TONE[tone];

const EVIDENCE_LABEL: Record<string, string> = {
  principalName: 'Compte', roles: 'Rôles', groups: 'Groupes', isMfaRegistered: 'MFA enregistrée', isMfaCapable: 'Capable de MFA', methods: 'Méthodes enregistrées', accountType: 'Type de compte', coverage: 'Situation', excludedBy: 'Exclu par', enabled: 'Compte actif', lastActivityAt: 'Dernière connexion connue', lastLogonTimestamp: 'lastLogonTimestamp', inactiveDays: 'Jours d’inactivité', thresholdDays: 'Seuil (jours)', precision: 'Précision', flag: 'Indicateur', certainty: 'Certitude', hasSpn: 'SPN présent', passwordLastSetAt: 'Dernier changement de mot de passe', onPremDomain: 'Domaine local', candidates: 'Candidats', reason: 'Motif', localAccount: 'Compte local', localEnabled: 'Actif en local', cloudEnabled: 'Actif dans le cloud', syncedFromOnPrem: 'Synchronisé depuis AD', policyPosture: 'État des politiques', mfaPolicies: 'Politiques MFA', holders: 'Détenteurs', limit: 'Limite', lastSuccessAt: 'Dernière réussite', hoursSince: 'Heures écoulées', thresholdHours: 'Seuil (heures)', datasets: 'Données concernées',
  adminCount: 'adminCount', notDelegated: 'NOT_DELEGATED positionné', protectedUsers: 'Membre de Protected Users', passwordNeverExpires: 'Mot de passe sans expiration', passwordAgeDays: 'Âge du mot de passe (jours)', createdAt: 'Créé le', createdDaysAgo: 'Créé il y a (jours)',
};
const EVIDENCE_VALUE: Record<string, string> = { EXCLUDED: 'Exclu d’une politique', NOT_TARGETED: 'Visé par aucune politique', APPROXIMATE: 'Approximative (réplication jusqu’à 14 jours)', SUSPECTED: 'Suspecté, non confirmé', ...POLICY_LABEL };

const isIso = (v: string) => /^\d{4}-\d{2}-\d{2}T/.test(v);
export function shortDate(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}
export function dateTime(iso: string | null | undefined): string {
  return iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
}

function evidenceValue(value: unknown): string {
  if (value === null || value === undefined) return 'Non renseigné';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return isIso(value) ? shortDate(value) : EVIDENCE_VALUE[value] ?? value;
  if (Array.isArray(value)) return value.length === 0 ? 'Aucun' : value.map(evidenceValue).join(', ');
  const item = value as Record<string, unknown>;
  if ('group' in item) return `${item.group}${Array.isArray(item.via) && item.via.length ? ` (via ${item.via.join(' → ')})` : ''}${item.firstSeenAt ? ` (depuis le ${shortDate(String(item.firstSeenAt))})` : ''}`;
  if ('dataset' in item) return `${DATASET_LABEL[String(item.dataset)] ?? item.dataset} : ${DATASET_META[item.status as DatasetStatus]?.label ?? item.status}`;
  if ('name' in item) return `${item.name}${item.state ? ` (${item.state === 'enabled' ? 'active' : item.state === 'disabled' ? 'désactivée' : 'mode rapport'})` : ''}`;
  return JSON.stringify(value);
}

/** Evidence as labelled lines. An unknown key is shown as it is rather than hidden: the proof must stay complete. */
export function evidenceLines(evidence: Record<string, unknown>): Array<{ label: string; value: string }> {
  return Object.entries(evidence).map(([key, value]) => ({ label: EVIDENCE_LABEL[key] ?? key, value: evidenceValue(value) }));
}

export type Overview = {
  metrics: Metrics | null;
  computedAt: string | null;
  definitions: Record<string, { label: string; formula: string; population: string }>;
  connections: Array<{ id: string; kind: 'ENTRA' | 'AD'; label: string; syncStatus: string; lastRunAt: string | null; lastRunStatus: RunStatus | null; lastErrorCode: string | null; lastSuccessAt: string | null; stale: boolean; coverage: Record<string, { status: DatasetStatus; errorCode?: string | null; collectedAt?: string | null; lastCompleteAt?: string | null; count?: number }> }>;
  limitedControls: Array<{ ruleId: string; name: string; status: ControlStatus; detail: string | null; scopeKey: string }>;
  topRecommendations: Recommendation[];
  /** What Sentinel never checks in an Active Directory (shown while one is connected). */
  adUncoveredAreas: string[];
};
export type Metrics = {
  posture: Posture;
  thresholds: { inactivityDays: number; staleAfterHours: number };
  coverage: { cloudIdentities: number; localIdentities: number; hybridConfirmed: number; hybridProbable: number; hybridAmbiguous: number; environments: { entra: number; ad: number } };
  mfa: { population: number; evaluable: number; registered: number; notRegistered: number; unknown: number; rate: number | null; rateIsPartial: boolean; localNotVerifiable: number; policy: Array<{ connectionId: string; state: PolicyPosture }> };
  privileged: { identified: number; evaluable: number; atRisk: number; insufficientlyVerifiable: number; cloud: number; local: number };
  hygiene: { inactive: number; disabledInSensitiveGroups: number; serviceAccountsToReview: number; hybridInconsistencies: number };
  findings: { open: Record<Severity, number>; notVerifiable: number; excepted?: number };
  controls: { total: number; risk: number; pass: number; notVerifiable: number; insufficientData: number; notRun: number; stale: number; collectionError: number };
  scopeLimits?: Array<'AD_PARTIAL_SCOPE'>;
};
export type Recommendation = { key: string; title: string; risk: string; explanation: string; technical: string; steps: string[]; prerequisites: string[]; license: string | null; effort: string; maxSeverity: Severity; affected: number; privilegedAffected: number; priority: string; status: RecommendationStatus; statusNote: string | null; statusBy: string | null; statusAt: string | null; controls: Array<{ id: string; name: string }> };
export type Confidence = 'CONFIRMED' | 'PROBABLE' | 'TO_INVESTIGATE';
/** How sure a finding is (P2-9): said next to its severity, so that a lead to investigate is never read as a proven risk. */
export const CONFIDENCE_META: Record<Confidence, { label: string; help: string; chip: string }> = {
  CONFIRMED: { label: 'Risque confirmé', help: 'La source l’établit directement (indicateur, rôle, politique).', chip: TONE.rose },
  PROBABLE: { label: 'Anomalie probable', help: 'Un indice juste dans la plupart des cas, qui peut tromper (dates répliquées, lecture de configuration).', chip: TONE.amber },
  TO_INVESTIGATE: { label: 'À investiguer', help: 'Quelque chose a changé ou semble anormal : seule une personne peut dire si c’est un risque.', chip: TONE.sky },
};
export type FindingException = { reason: string | null; by: string | null; at: string | null; until: string; active: boolean };
export type Finding = { id: string; ruleId: string; ruleVersion: number; ruleName: string; category: string | null; connectionId: string | null; environment: string | null; identityId: string | null; subjectScope: string; subjectLabel: string; severity: Severity; state: FindingState; evidence: Record<string, unknown>; isDuplicate: boolean; collectedAt: string | null; firstDetectedAt: string; lastObservedAt: string; resolvedAt: string | null; reopenCount: number; trend: string; confidence?: Confidence; exception?: FindingException | null };
export type FindingDetail = Finding & { events: Array<{ event: string; at: string }>; rule: { name: string; description: string; rationale: string; limits: string; version: number; conclusions: { risk: string; pass: string; unknown: string } } | null; recommendation: Omit<Recommendation, 'status' | 'priority' | 'affected' | 'privilegedAffected' | 'maxSeverity' | 'controls' | 'statusNote' | 'statusBy' | 'statusAt'> | null };
export type IdentityRow = { id: string; connectionId: string; sourceObjectId: string; source: 'ENTRA' | 'AD'; kind: string; displayName: string | null; principalName: string | null; accountName: string | null; enabled: boolean | null; syncedFromOnPrem: boolean | null; lastActivityAt: string | null; lastActivitySource: string | null; activityObservedAt: string | null; mfaStatus: MfaStatus; serviceAccount: string; missingSince: string | null; environment: string | null; privileges: Array<{ name: string; tier: number; assignment: string; via: string[] }>; openFindings: number; openFindingsTop?: Severity | null; correlation: CorrelationStatus | null };
export type IdentityDetail = Omit<IdentityRow, 'openFindings' | 'openFindingsTop' | 'correlation' | 'privileges'> & { sourceObjectId: string; mfaCapable: boolean | null; mfaMethods: string[] | null; mfaObservedAt: string | null; activityObservedAt: string | null; onPremDomain: string | null; signals: Record<string, unknown>; firstSeenAt: string; lastSeenAt: string; createdAtSource: string | null; privileges: Array<{ name: string; tier: number; assignment: string; via: string[]; scope: string | null; firstSeenAt: string; lastSeenAt?: string | null; type: string }>; findings: Finding[]; correlations: Array<{ id: string; status: CorrelationStatus; method: string; confidence: number; adminDecision: string | null; other: { id: string; displayName: string | null; principalName: string | null; source: string } | null }> };
export type Paged<T> = { total: number; page: number; limit: number; data: T[] };
export type Run = { id: string; trigger: string; status: RunStatus; stage: string | null; lastActivityAt?: string | null; coverage: Record<string, { status: DatasetStatus; count?: number; errorCode?: string | null }>; counts: Record<string, unknown>; errorCode: string | null; startedAt: string | null; finishedAt: string | null; createdAt: string };
/** FUN-18: what a run in progress is doing, said in words. Unknown stages are shown as such, never hidden. */
export const RUN_STAGE_LABEL: Record<string, string> = {
  USERS: 'Lecture des comptes', MFA: 'Lecture des méthodes MFA', ROLES: 'Lecture des rôles', POLICIES: 'Lecture des politiques',
  RECEIVED: 'Envoi de l’agent reçu, en attente de traitement', PROCESSING: 'Traitement de l’envoi', STORING: 'Enregistrement', FINISHING: 'Analyse',
};
export function runProgressLabel(run: Pick<Run, 'status' | 'stage' | 'trigger'>): string | null {
  if (run.status !== 'RUNNING' && run.status !== 'QUEUED') return null;
  if (run.status === 'QUEUED') return 'En file d’attente';
  if (!run.stage) return run.trigger === 'AGENT' ? 'Envoi de l’agent en cours' : 'Démarrage';
  return RUN_STAGE_LABEL[run.stage] ?? `Étape ${run.stage}`;
}
export type { Agent } from './sentinel-agents';
export type Connection = Overview['connections'][number] & { status: string; tenantId: string | null; domainName: string | null; grantedPermissions: string[]; missingPermissions: string[]; posture?: { foreignMembers?: number; forestComplete?: boolean }; syncStartedAt: string | null; baselineAt: string | null; autoSyncEnabled: boolean; createdAt: string; agents: Agent[]; enrollmentKeys?: EnrollmentKey[] };
export type ConnectionList = { microsoftConfigured: boolean; requiredPermissions: Array<{ permission: string; purpose: string; acceptedAlso?: string[] }>; connections: Connection[] };
