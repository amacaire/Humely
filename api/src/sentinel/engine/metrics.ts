import { tenantPolicyPosture, type PolicyPosture } from './ca-analysis';
import type { AnalysisInput, ControlResult, FindingDraft, Identity, Severity } from './types';

/**
 * Every number Sentinel shows, computed once per analysis and stored: no page recomputes them, so no two pages can disagree. Each carries its population, and a rate is null when
 * it cannot be computed honestly. There is deliberately no global score. METRIC_DEFINITIONS documents each formula and is shown as is in the interface.
 */
export const METRIC_DEFINITIONS = {
  mfaCoverage: { label: 'Couverture MFA vérifiable', formula: 'Comptes cloud actifs (personnes et invités) avec une méthode enregistrée ÷ comptes cloud actifs dont l’état est connu.', population: 'Dénominateur : comptes actifs présents dans le rapport d’enregistrement. Les comptes inconnus en sont exclus et comptés à part. Les comptes AD n’y figurent pas : leur MFA n’est pas vérifiable.' },
  privilegedAtRisk: { label: 'Comptes privilégiés à risque', formula: 'Comptes distincts détenant un privilège observé et portant au moins un constat ouvert de sévérité moyenne ou plus.', population: 'Rôles d’annuaire suivis et groupes AD sensibles du domaine collecté. Un compte confirmé dans les deux sources compte une fois.' },
  privilegedEvaluable: { label: 'Comptes privilégiés évaluables', formula: 'Comptes privilégiés cloud dont l’état MFA est connu.', population: 'Les comptes AD ne sont pas évaluables sur ce point.' },
  inactive: { label: 'Comptes inactifs à risque', formula: 'Constats ouverts des contrôles d’inactivité, sans double compte.', population: 'Comptes actifs dont la dernière activité connue dépasse le seuil réglé. Sans date, ils sont indéterminés et non comptés.' },
  hybrid: { label: 'Incohérences hybrides', formula: 'Constats ouverts des contrôles hybrides.', population: 'Comptes cloud synchronisés depuis un domaine collecté.' },
} as const;

export type PostureLevel = 'NOT_CONNECTED' | 'NO_DATA' | 'ACTION_REQUIRED' | 'ATTENTION_NEEDED' | 'INCOMPLETE' | 'NO_MAJOR_RISK_DETECTED';

export type Metrics = {
  posture: PostureLevel;
  thresholds: { inactivityDays: number; staleAfterHours: number };
  coverage: { cloudIdentities: number; localIdentities: number; hybridConfirmed: number; hybridProbable: number; hybridAmbiguous: number; environments: { entra: number; ad: number } };
  mfa: {
    population: number; evaluable: number; registered: number; notRegistered: number; unknown: number;
    /** null when nothing is evaluable. `rateIsPartial`: some of the population could not be evaluated. */
    rate: number | null; rateIsPartial: boolean;
    localNotVerifiable: number;
    policy: Array<{ connectionId: string; state: PolicyPosture }>;
  };
  privileged: { identified: number; evaluable: number; atRisk: number; insufficientlyVerifiable: number; cloud: number; local: number };
  hygiene: { inactive: number; disabledInSensitiveGroups: number; serviceAccountsToReview: number; hybridInconsistencies: number };
  /** `excepted`: open findings under a running, documented exception (P2-9): listed, not counted. */
  findings: { open: Record<Severity, number>; notVerifiable: number; excepted: number };
  controls: { total: number; risk: number; pass: number; notVerifiable: number; insufficientData: number; notRun: number; stale: number; collectionError: number };
  /** Lasting limits of the analysis itself, independent of the data: `AD_PARTIAL_SCOPE` while an Active Directory is connected (see AD_UNCOVERED_AREAS). */
  scopeLimits: Array<'AD_PARTIAL_SCOPE'>;
};

const emptySeverities = (): Record<Severity, number> => ({ CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 });

export function computeMetrics(input: AnalysisInput, controls: ControlResult[], openFindings: Array<Pick<FindingDraft, 'severity' | 'identityId' | 'ruleId' | 'duplicateOfFingerprint'> & { state?: string; excepted?: boolean }>): Metrics {
  const activeConnections = new Set(input.connections.filter((c) => c.status === 'ACTIVE').map((c) => c.id));
  const present = input.identities.filter((i) => !i.missingSince && activeConnections.has(i.connectionId));
  const presentById = new Map(present.map((i) => [i.id, i]));
  const people = (i: Identity) => i.kind === 'USER' || i.kind === 'GUEST';

  const cloud = present.filter((i) => i.source === 'ENTRA' && i.kind !== 'SERVICE_PRINCIPAL');
  const local = present.filter((i) => i.source === 'AD');
  const pairs = input.correlations;
  const presentPair = (c: (typeof pairs)[number]) => presentById.has(c.cloudIdentityId) && presentById.has(c.localIdentityId);

  // A value kept from an earlier run is not today's knowledge: while the report cannot be read, everyone's MFA is unknown.
  const readableMfa = new Set(input.connections.filter((c) => c.coverage.mfaRegistration?.status === 'COMPLETE' || c.coverage.mfaRegistration?.status === 'PARTIAL').map((c) => c.id));
  const mfaKnown = (i: Identity) => readableMfa.has(i.connectionId) && (i.mfaStatus === 'REGISTERED' || i.mfaStatus === 'NOT_REGISTERED');
  const mfaScope = cloud.filter((i) => people(i) && i.enabled === true);
  const registered = mfaScope.filter((i) => mfaKnown(i) && i.mfaStatus === 'REGISTERED').length;
  const notRegistered = mfaScope.filter((i) => mfaKnown(i) && i.mfaStatus === 'NOT_REGISTERED').length;
  const evaluable = registered + notRegistered;

  const privilegedIds = new Set(input.privileges.filter((p) => presentById.has(p.identityId)).map((p) => p.identityId));
  const privileged = [...privilegedIds].map((id) => presentById.get(id) as Identity).filter((i) => i.kind !== 'SERVICE_PRINCIPAL');
  const cloudPrivileged = privileged.filter((i) => i.source === 'ENTRA');
  const localPrivileged = privileged.filter((i) => i.source === 'AD');
  const cloudOfLocal = new Map(pairs.filter((c) => c.status === 'CONFIRMED').map((c) => [c.localIdentityId, c.cloudIdentityId]));
  // A person confirmed in both sources is one privileged person.
  const distinctPerson = (identity: Identity) => cloudOfLocal.get(identity.id) ?? identity.id;

  const counted = openFindings.filter((f) => !f.duplicateOfFingerprint && f.state !== 'NOT_VERIFIABLE' && !f.excepted);
  const open = emptySeverities();
  for (const finding of counted) open[finding.severity] += 1;
  const privilegeRisk = new Set(counted.filter((f) => f.identityId && privilegedIds.has(f.identityId) && ['CRITICAL', 'HIGH', 'MEDIUM'].includes(f.severity)).map((f) => distinctPerson(presentById.get(f.identityId as string) as Identity)));
  const countRule = (...ids: string[]) => counted.filter((f) => ids.includes(f.ruleId)).length;

  const countControls = (status: ControlResult['status']) => controls.filter((c) => c.status === status).length;
  const metrics: Metrics = {
    posture: 'NO_DATA',
    thresholds: { inactivityDays: input.thresholds.inactivityDays, staleAfterHours: input.thresholds.staleAfterHours },
    coverage: {
      cloudIdentities: cloud.length,
      localIdentities: local.length,
      hybridConfirmed: pairs.filter((c) => c.status === 'CONFIRMED' && presentPair(c)).length,
      hybridProbable: pairs.filter((c) => c.status === 'PROBABLE' && presentPair(c)).length,
      hybridAmbiguous: new Set(pairs.filter((c) => c.status === 'AMBIGUOUS' && presentPair(c)).map((c) => c.cloudIdentityId)).size,
      environments: { entra: input.connections.filter((c) => c.status === 'ACTIVE' && c.kind === 'ENTRA').length, ad: input.connections.filter((c) => c.status === 'ACTIVE' && c.kind === 'AD').length },
    },
    mfa: {
      population: mfaScope.length,
      evaluable,
      registered,
      notRegistered,
      unknown: mfaScope.length - evaluable,
      rate: evaluable > 0 ? Math.round((registered / evaluable) * 1000) / 10 : null,
      rateIsPartial: evaluable < mfaScope.length,
      localNotVerifiable: local.filter((i) => people(i) && i.enabled === true).length,
      policy: input.connections.filter((c) => c.status === 'ACTIVE' && c.kind === 'ENTRA').map((c) => ({ connectionId: c.id, state: policyState(c.coverage, c.posture) })),
    },
    privileged: {
      identified: new Set(privileged.map(distinctPerson)).size,
      evaluable: cloudPrivileged.filter(mfaKnown).length,
      atRisk: privilegeRisk.size,
      insufficientlyVerifiable: cloudPrivileged.filter((i) => i.enabled === true && !mfaKnown(i)).length + localPrivileged.filter((i) => !cloudOfLocal.has(i.id) && i.enabled === true).length,
      cloud: cloudPrivileged.length,
      local: localPrivileged.length,
    },
    hygiene: {
      inactive: countRule('ENTRA_INACTIVE', 'AD_INACTIVE', 'ENTRA_PRIV_INACTIVE', 'AD_PRIV_INACTIVE'),
      disabledInSensitiveGroups: countRule('AD_PRIV_DISABLED', 'ENTRA_PRIV_DISABLED'),
      serviceAccountsToReview: countRule('AD_SERVICE_ACCOUNT_REVIEW'),
      hybridInconsistencies: countRule('HYBRID_UNCORRELATED', 'HYBRID_AMBIGUOUS', 'HYBRID_STATE_MISMATCH'),
    },
    findings: { open, notVerifiable: openFindings.filter((f) => f.state === 'NOT_VERIFIABLE' && !f.duplicateOfFingerprint).length, excepted: openFindings.filter((f) => f.excepted && f.state !== 'NOT_VERIFIABLE' && !f.duplicateOfFingerprint).length },
    controls: { total: controls.length, risk: countControls('RISK'), pass: countControls('PASS'), notVerifiable: countControls('NOT_VERIFIABLE'), insufficientData: countControls('INSUFFICIENT_DATA'), notRun: countControls('NOT_RUN'), stale: countControls('STALE'), collectionError: countControls('COLLECTION_ERROR') },
    scopeLimits: input.connections.some((c) => c.status === 'ACTIVE' && c.kind === 'AD') ? ['AD_PARTIAL_SCOPE'] : [],
  };
  metrics.posture = postureLevel(metrics, input);
  return metrics;
}

function policyState(coverage: AnalysisInput['connections'][number]['coverage'], posture: AnalysisInput['connections'][number]['posture']): PolicyPosture {
  // A policy state is only worth saying if both sources were readable: an old reading is not shown as today's.
  if (coverage.caPolicies?.status !== 'COMPLETE' || coverage.securityDefaults?.status !== 'COMPLETE') return 'NOT_VERIFIABLE';
  return tenantPolicyPosture(posture);
}

/**
 * What Sentinel does not look at in an Active Directory, whatever the data says (FUN-02). Shown with the posture, and the reason why a domain can never read
 * "no major risk detected": accounts and groups are only part of an AD's attack surface.
 */
export const AD_UNCOVERED_AREAS = [
  'Comptes ordinateurs et contrôleurs de domaine (délégations, systèmes obsolètes)',
  'Permissions et délégations de contrôle (ACL, droits de réplication DCSync, AdminSDHolder)',
  'Stratégies de groupe (GPO) et politiques de mots de passe à grain fin',
  'Paramètres des protocoles d’authentification (signature LDAP, NTLM, RC4)',
  'Relations d’approbation, services de certificats (ADCS), LAPS',
] as const;

/** Never a promise of safety: the best a posture can say is that no major risk was detected, and only when everything could actually be checked. */
function postureLevel(m: Metrics, input: AnalysisInput): PostureLevel {
  const active = input.connections.filter((c) => c.status === 'ACTIVE');
  if (active.length === 0) return 'NOT_CONNECTED';
  if (!active.some((c) => c.lastSuccessAt)) return m.findings.open.CRITICAL > 0 ? 'ACTION_REQUIRED' : 'NO_DATA';
  if (m.findings.open.CRITICAL > 0) return 'ACTION_REQUIRED';
  if (m.findings.open.HIGH > 0) return 'ATTENTION_NEEDED';
  const couldNotConclude = m.controls.collectionError + m.controls.stale + m.controls.notRun + m.controls.insufficientData;
  const realLimits = m.controls.notVerifiable - m.coverage.environments.ad; // AD's MFA control is never verifiable, by nature.
  // An Active Directory is only checked for its accounts and groups (AD_UNCOVERED_AREAS): its posture can never be called free of major risk.
  return couldNotConclude > 0 || realLimits > 0 || m.scopeLimits.length > 0 ? 'INCOMPLETE' : 'NO_MAJOR_RISK_DETECTED';
}

