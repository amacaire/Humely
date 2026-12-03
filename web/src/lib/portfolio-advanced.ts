// Pure (Vitest-testable): what the reseller's advanced tools show — brand, integrations (API keys, webhooks), partner offer and statement, alerts, journal,
// comparison, analysis assistant, distribution and the client's read-only space. The API decides what is allowed and computes every figure; these helpers
// only give the shapes it answers and word them.

import type { OrgStatus, Role } from './portfolio-view';

// ── Brand ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Cabinet = { id: string; name: string; logoUrl: string | null; hasLogo: boolean; senderName: string | null; role: Role };
export type BrandState = { cabinets: Cabinet[]; defaultCabinetId: string | null; applyToNewClients: boolean; clientsWearing: number; surfaces: string[]; never: string };

// ── Integrations ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type IntegrationsMeta = { scopes: Array<{ value: string; label: string }>; events: Array<{ value: string; label: string }>; baseUrl: string };
export type ApiKeyRow = { id: string; name: string; prefix: string; scopes: string[]; createdAt: string; lastUsedAt: string | null; expiresAt: string | null; revokedAt: string | null; usable: boolean };
export type WebhookRow = { id: string; url: string; events: string[]; enabled: boolean; consecutiveFailures: number; disabledReason: string | null; createdAt: string };
export type DeliveryRow = { id: string; event: string; status: 'PENDING' | 'DELIVERED' | 'FAILED'; attempts: number; responseStatus: number | null; lastError: string | null; createdAt: string; deliveredAt: string | null; nextAttemptAt: string | null };
export const DELIVERY_LABEL: Record<DeliveryRow['status'], string> = { PENDING: 'En attente', DELIVERED: 'Remis', FAILED: 'Échec définitif' };

/** The state of a key in words. A revoked or expired key is never "usable", whatever its dates say. */
export function keyState(key: Pick<ApiKeyRow, 'revokedAt' | 'expiresAt' | 'usable'>): string {
  if (key.revokedAt) return 'Révoquée';
  if (!key.usable) return key.expiresAt ? 'Expirée' : 'Inutilisable';
  return key.expiresAt ? `Valable jusqu’au ${new Date(key.expiresAt).toLocaleDateString('fr-FR')}` : 'Active';
}

/** A ready-to-copy example for the documentation block (the key is a placeholder: the real one is shown once, at creation). */
export function curlExample(baseUrl: string, origin: string): string {
  return [
    `curl -X POST ${origin}${baseUrl}/organizations \\`,
    '  -H "Authorization: Bearer hk_live_VOTRE_CLE" \\',
    '  -H "Idempotency-Key: ticket-12345" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '{"name":"Cabinet Martin SARL","ownerEmail":"dirigeant@martin.fr"}'`,
  ].join('\n');
}

// ── Offer and statement ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Tier = { minClients: number; discountPercent: number };
export type OfferInfo = { isReseller: boolean; acceptedTermsVersion: number | null; activatedAt: string | null; offer: { name: string; currency: string; tiers: Tier[]; terms: string; termsVersion: number } | null; selfServiceAvailable: boolean };
export type StatementLine = { id: string; name: string; plan: string | null; employees: number; billable: boolean; listCents: number; discountCents: number; netCents: number };
export type Statement = { currency: string; billableClients: number; tier: Tier | null; next: { tier: Tier; missing: number } | null; lines: StatementLine[]; listCents: number; discountCents: number; netCents: number };
export type StatementResponse = { offer: { name: string; currency: string; tiers: Tier[] } | null; statement: Statement; estimate: true };

export const formatMoney = (cents: number, currency = 'EUR'): string => (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency });
const csvText = (v: string) => { const t = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const euros = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** The statement as a spreadsheet file: BOM, semicolons, a client named like a formula is text. An ESTIMATE — the file says so on its first line. */
export function statementCsv(s: Statement, offerName: string | null): string {
  const head = [`Estimation mensuelle, pas une facture${offerName ? ` — offre « ${offerName} »` : ' — aucune offre partenaire définie : prix publics'}`];
  const cols = ['Client', 'Offre', 'Collaborateurs', 'Facturable', 'Prix public (mensuel)', 'Remise', 'Net (mensuel)'];
  const lines = s.lines.map((l) => [csvText(l.name), l.plan ?? '', String(l.employees), l.billable ? 'oui' : 'non', euros(l.listCents), euros(l.discountCents), euros(l.netCents)].join(';'));
  const total = ['Total', '', '', String(s.billableClients), euros(s.listCents), euros(s.discountCents), euros(s.netCents)].join(';');
  return `﻿${[csvText(head[0]), cols.join(';'), ...lines, total].join('\r\n')}\r\n`;
}

export function tierSentence(tier: Tier | null, next: Statement['next']): string {
  const here = tier ? `Palier atteint : ${tier.discountPercent} % de remise à partir de ${tier.minClients} clients.` : 'Aucun palier atteint pour l’instant.';
  return next ? `${here} Encore ${next.missing} client${next.missing > 1 ? 's' : ''} payant${next.missing > 1 ? 's' : ''} pour passer à ${next.tier.discountPercent} %.` : here;
}

// ── Alerts ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type AlertKind = 'RISK_ABOVE' | 'RISK_RISE' | 'CLICK_RATE_ABOVE' | 'TRAINING_BELOW' | 'PAYMENT_LATE' | 'TRIAL_ENDING' | 'CAMPAIGN_FAILED' | 'DORMANT';
export const ALERT_KINDS: Array<{ kind: AlertKind; label: string; unit: string | null; fallback: number | null; min: number; max: number }> = [
  { kind: 'RISK_ABOVE', label: 'Score de risque au-dessus de…', unit: 'sur 100', fallback: 70, min: 1, max: 100 },
  { kind: 'RISK_RISE', label: 'Risque en hausse de… points en 30 jours', unit: 'points', fallback: 5, min: 1, max: 100 },
  { kind: 'CLICK_RATE_ABOVE', label: 'Taux de clic (90 j) au-dessus de…', unit: '%', fallback: 25, min: 1, max: 100 },
  { kind: 'TRAINING_BELOW', label: 'Formations terminées sous…', unit: '%', fallback: 50, min: 1, max: 100 },
  { kind: 'PAYMENT_LATE', label: 'Paiement en retard', unit: null, fallback: null, min: 0, max: 0 },
  { kind: 'TRIAL_ENDING', label: 'Essai bientôt terminé ou terminé', unit: null, fallback: null, min: 0, max: 0 },
  { kind: 'CAMPAIGN_FAILED', label: 'Campagne en échec', unit: null, fallback: null, min: 0, max: 0 },
  { kind: 'DORMANT', label: 'Client sans activité', unit: null, fallback: null, min: 0, max: 0 },
];
export type AlertRule = { id: string; kind: AlertKind; label: string; unit: string | null; threshold: number | null; tag: string | null; enabled: boolean };
export type OpenAlert = { id: string; ruleId: string; organizationId: string; name: string; severity: 'critical' | 'warning' | 'info'; message: string; since: string; told: boolean };
export type AlertsResponse = { rules: AlertRule[]; open: OpenAlert[]; daily: { enabled: boolean; lastSentDate: string | null } };

/** "Score de risque au-dessus de 70 sur 100 · étiquette Santé". */
export function ruleSentence(rule: Pick<AlertRule, 'label' | 'threshold' | 'unit' | 'tag'>): string {
  // The threshold goes where the label has its ellipsis; a unit is added only when the label ends there ("…de 70 sur 100"), not when it already says it ("de… points en 30 jours").
  const base = rule.threshold !== null ? rule.label.replace('…', ` ${rule.threshold}`).replace(/\s+/g, ' ') + (rule.label.endsWith('…') && rule.unit ? ` ${rule.unit}` : '') : rule.label;
  return rule.tag ? `${base} · clients « ${rule.tag} »` : base;
}
/** Valid threshold for a kind (the API re-checks). */
export function thresholdProblem(kind: AlertKind, value: number | null): string | null {
  const spec = ALERT_KINDS.find((k) => k.kind === kind)!;
  if (!spec.unit) return null;
  return value !== null && Number.isInteger(value) && value >= spec.min && value <= spec.max ? null : `Un entier de ${spec.min} à ${spec.max}.`;
}
export const SEVERITY_LABEL: Record<OpenAlert['severity'], string> = { critical: 'Critique', warning: 'À surveiller', info: 'Information' };

// ── The client's read-only space ──────────────────────────────────────────────────────────────────────────────────────────────────────
export type ShareRow = { id: string; label: string; state: 'ACTIVE' | 'EXPIRED' | 'REVOKED'; createdAt: string; expiresAt: string; lastViewedAt: string | null; viewCount: number; includeBenchmark: boolean };
export const SHARE_STATE_LABEL: Record<ShareRow['state'], string> = { ACTIVE: 'Actif', EXPIRED: 'Expiré', REVOKED: 'Retiré' };
export const viewsLabel = (n: number): string => (n === 0 ? 'Jamais consulté' : n === 1 ? 'Consulté 1 fois' : `Consulté ${n} fois`);
export type PublicShare = {
  organization: { name: string; logoUrl: string | null }; cabinet: { name: string } | null; expiresAt: string; label: string; generatedAt: string;
  risk: null | { masked: true } | { masked: false; score: number | null; level: string | null; levelLabel: string | null; trend: string; change30d: number | null; change90d: number | null; coverage: number; calculatedOn: string; dataState: string };
  rates: { click: number | null; report: number | null; training: number | null };
  series: Array<{ date: string; score: number }>; campaigns: Array<{ name: string; completedAt: string | null }>; benchmark: { label: string } | null;
};
const TREND_WORDS: Record<string, string> = { IMPROVING: 'en amélioration', STABLE: 'stable', DETERIORATING: 'en dégradation', INSUFFICIENT_DATA: 'tendance non mesurable' };
export const trendWords = (trend: string): string => TREND_WORDS[trend] ?? trend;
/** What a lower score means, said plainly to someone who is not an analyst. */
export const SCORE_EXPLANATION = 'Le score va de 0 à 100 : plus il est bas, mieux les équipes résistent aux tentatives d’hameçonnage.';

export type { OrgStatus };
