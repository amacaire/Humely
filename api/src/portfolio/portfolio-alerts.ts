// Pure (Jest-testable): custom alerts of a reseller across their clients, and the daily summary e-mail.
//
// A rule is evaluated per client, from the same facts the portfolio already shows (the latest risk snapshot of each client, and its signals), so an alert
// can never say more than the portfolio does. The service decides WHICH clients are evaluated (only those whose figures the person may read); this
// module only decides "does this client match this rule", and what has changed since the last evaluation.

import type { ReportRow } from './portfolio-report';

export const ALERT_KINDS = ['RISK_ABOVE', 'RISK_RISE', 'CLICK_RATE_ABOVE', 'TRAINING_BELOW', 'PAYMENT_LATE', 'TRIAL_ENDING', 'CAMPAIGN_FAILED', 'DORMANT'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export const MAX_RULES_PER_ACCOUNT = 20;

type KindSpec = { label: string; /** unit of the threshold, null when the rule has none */ unit: string | null; min?: number; max?: number; fallback?: number; severity: 'critical' | 'warning' | 'info'; needs: 'risk' | 'signal' };
export const KIND_SPECS: Record<AlertKind, KindSpec> = {
  RISK_ABOVE: { label: 'Score de risque au-dessus de…', unit: 'sur 100', min: 1, max: 100, fallback: 70, severity: 'critical', needs: 'risk' },
  RISK_RISE: { label: 'Risque en hausse de… points en 30 jours', unit: 'points', min: 1, max: 100, fallback: 5, severity: 'warning', needs: 'risk' },
  CLICK_RATE_ABOVE: { label: 'Taux de clic (90 j) au-dessus de…', unit: '%', min: 1, max: 100, fallback: 25, severity: 'warning', needs: 'risk' },
  TRAINING_BELOW: { label: 'Formations terminées sous…', unit: '%', min: 1, max: 100, fallback: 50, severity: 'info', needs: 'risk' },
  PAYMENT_LATE: { label: 'Paiement en retard', unit: null, severity: 'critical', needs: 'signal' },
  TRIAL_ENDING: { label: 'Essai bientôt terminé ou terminé', unit: null, severity: 'warning', needs: 'signal' },
  CAMPAIGN_FAILED: { label: 'Campagne en échec', unit: null, severity: 'warning', needs: 'signal' },
  DORMANT: { label: 'Client sans activité', unit: null, severity: 'info', needs: 'signal' },
};

export type AlertRuleInput = { kind: AlertKind; threshold: number | null; tag: string | null };
export type RuleResult = { ok: true; rule: AlertRuleInput } | { ok: false; error: string };

export function cleanRule(input: { kind?: unknown; threshold?: unknown; tag?: unknown }): RuleResult {
  if (typeof input.kind !== 'string' || !(ALERT_KINDS as readonly string[]).includes(input.kind)) return { ok: false, error: 'Type d’alerte inconnu.' };
  const kind = input.kind as AlertKind;
  const spec = KIND_SPECS[kind];
  let threshold: number | null = null;
  if (spec.unit) {
    const value = input.threshold === undefined || input.threshold === null ? spec.fallback! : input.threshold;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < spec.min! || value > spec.max!) return { ok: false, error: `Le seuil est un entier de ${spec.min} à ${spec.max}.` };
    threshold = value;
  }
  const tag = typeof input.tag === 'string' && input.tag.trim() ? input.tag.trim().slice(0, 30) : null;
  return { ok: true, rule: { kind, threshold, tag } };
}

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type AlertClient = { id: string; name: string; status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'; tags: string[]; row: ReportRow | null; signalCodes: string[] };
export type Evaluation = { match: boolean; severity: 'critical' | 'warning' | 'info'; message: string };

/**
 * Does this client match this rule? A client that is not active is never alerted on (the reseller switched it off on purpose), a tag-scoped rule only
 * looks at the clients with that tag, and a figure-based rule needs the figure: a client without one never matches (no number is no alert).
 */
export function evaluateRule(rule: AlertRuleInput, client: AlertClient): Evaluation | null {
  if (client.status !== 'ACTIVE') return null;
  if (rule.tag && !client.tags.some((t) => norm(t) === norm(rule.tag!))) return null;
  const spec = KIND_SPECS[rule.kind];
  const row = client.row;
  const hit = (message: string): Evaluation => ({ match: true, severity: spec.severity, message });
  switch (rule.kind) {
    case 'RISK_ABOVE': return row && row.score !== null && row.score >= rule.threshold! ? hit(`Risque ${row.score}/100 (seuil ${rule.threshold})`) : null;
    case 'RISK_RISE': return row && row.change30d !== null && row.change30d >= rule.threshold! ? hit(`Risque en hausse de ${row.change30d} points en 30 jours`) : null;
    case 'CLICK_RATE_ABOVE': return row && row.clickRate !== null && row.clickRate >= rule.threshold! ? hit(`Taux de clic ${row.clickRate} % (seuil ${rule.threshold} %)`) : null;
    case 'TRAINING_BELOW': return row && row.trainingRate !== null && row.trainingRate < rule.threshold! ? hit(`Formations terminées : ${row.trainingRate} % (seuil ${rule.threshold} %)`) : null;
    case 'PAYMENT_LATE': return client.signalCodes.includes('PAYMENT_LATE') ? hit('Paiement en retard') : null;
    case 'TRIAL_ENDING': return client.signalCodes.includes('TRIAL_ENDING') || client.signalCodes.includes('TRIAL_ENDED') ? hit('Essai bientôt terminé ou terminé') : null;
    case 'CAMPAIGN_FAILED': return client.signalCodes.includes('CAMPAIGN_FAILED') ? hit('Campagne en échec') : null;
    case 'DORMANT': return client.signalCodes.includes('DORMANT') ? hit('Aucune activité depuis longtemps') : null;
    default: return null;
  }
}

export type OpenEvent = { ruleId: string; organizationId: string; resolvedAt: Date | null };
export type Match = { ruleId: string; organizationId: string; severity: string; message: string };
/**
 * What changed since the last evaluation. NEW: a match with no event, or whose event was resolved (it comes back: told again). REFRESH: still matching.
 * RESOLVE: an open event whose client no longer matches. A rule or client that was not evaluated this time (`evaluated`) is left alone: a figure the person
 * may no longer read is not "resolved", it is just not looked at.
 */
export function reconcile(existing: OpenEvent[], matches: Match[], evaluated: { ruleId: string; organizationId: string }[]) {
  const key = (e: { ruleId: string; organizationId: string }) => `${e.ruleId}|${e.organizationId}`;
  const byKey = new Map(existing.map((e) => [key(e), e]));
  const matched = new Set(matches.map(key));
  const looked = new Set(evaluated.map(key));
  return {
    create: matches.filter((m) => { const e = byKey.get(key(m)); return !e || e.resolvedAt !== null; }),
    refresh: matches.filter((m) => { const e = byKey.get(key(m)); return e && e.resolvedAt === null; }),
    resolve: existing.filter((e) => e.resolvedAt === null && looked.has(key(e)) && !matched.has(key(e))),
  };
}

// ── The daily summary ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type DailyAlert = { name: string; message: string; severity: string };
export type DailyDigestData = { firstName: string; dateLabel: string; fresh: DailyAlert[]; openCount: number; url: string };

const BRAND = '#6d28d9';
const INK = '#0f172a';
const MUTED = '#475569';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Whether there is anything worth an e-mail: a summary that says "nothing" every morning teaches people to ignore it. */
export const worthSending = (fresh: DailyAlert[]): boolean => fresh.length > 0;

export function renderDailyDigest(data: DailyDigestData): { subject: string; html: string; text: string } {
  if (!/^https?:\/\/[^\s"'<>]+$/.test(data.url)) throw new Error('Lien invalide.');
  const n = data.fresh.length;
  const subject = `${n} nouvelle${n > 1 ? 's' : ''} alerte${n > 1 ? 's' : ''} sur votre portefeuille — ${data.dateLabel}`;
  const hello = data.firstName.trim() ? `Bonjour ${data.firstName.trim()},` : 'Bonjour,';
  const items = data.fresh.slice(0, 20).map((a) => `<li style="margin:0 0 6px 0;"><strong style="color:${INK};">${esc(a.name)}</strong> — ${esc(a.message)}</li>`).join('');
  const more = data.fresh.length > 20 ? `<p style="margin:8px 0 0 0;font-size:13px;color:${MUTED};">… et ${data.fresh.length - 20} autre${data.fresh.length - 20 > 1 ? 's' : ''}.</p>` : '';
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(subject)}</title></head><body style="margin:0;padding:0;background:#f4f3f8;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:32px 16px;"><table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 4px 16px 4px;font-family:${FONT};font-size:22px;font-weight:700;color:${BRAND};">humely</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e7e4f4;border-radius:16px;padding:32px 36px;font-family:${FONT};">
<h1 style="margin:0;font-size:20px;line-height:28px;color:${INK};">${n} nouvelle${n > 1 ? 's' : ''} alerte${n > 1 ? 's' : ''}</h1>
<p style="margin:10px 0 0 0;font-size:15px;line-height:24px;color:${MUTED};">${esc(hello)} voici ce qui a changé sur vos clients depuis hier. ${data.openCount} alerte${data.openCount > 1 ? 's sont' : ' est'} ouverte${data.openCount > 1 ? 's' : ''} au total.</p>
<ul style="margin:16px 0 0 0;padding-left:18px;font-size:14px;line-height:22px;color:${MUTED};">${items}</ul>${more}
<p style="margin:24px 0 0 0;"><a href="${esc(data.url)}" target="_blank" style="display:inline-block;padding:13px 28px;background:${BRAND};color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:10px;">Voir mes alertes</a></p>
</td></tr><tr><td align="center" style="padding:20px 12px 0 12px;font-family:${FONT};font-size:12px;line-height:19px;color:#6b6a80;">Vous recevez ce résumé car vous l’avez activé dans Mes organisations → Alertes. Vous pouvez le désactiver au même endroit.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [subject, '', `${hello} voici ce qui a changé sur vos clients depuis hier (${data.openCount} alerte${data.openCount > 1 ? 's' : ''} ouverte${data.openCount > 1 ? 's' : ''} au total).`, '', ...data.fresh.slice(0, 20).map((a) => `- ${a.name} — ${a.message}`), ...(data.fresh.length > 20 ? [`… et ${data.fresh.length - 20} autre(s).`] : []), '', `Voir mes alertes : ${data.url}`].join('\n');
  return { subject, html, text };
}
