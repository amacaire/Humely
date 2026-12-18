import { CONTROL_META, DATASET_LABEL, errorMessage, type ControlStatus, type Metrics, type Overview, type Posture, type Severity } from './sentinel';

// Pure module (Vitest-testable): how the Sentinel overview reads the stored analysis. Nothing here computes a risk: every number comes from the API, this file
// only groups, orders and words it. No score, no threshold, no severity is invented.

export type Tone = 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The state, in one sentence

export const POSTURE_TONE: Record<Posture, Tone> = { NOT_CONNECTED: 'slate', NO_DATA: 'slate', ACTION_REQUIRED: 'rose', ATTENTION_NEEDED: 'amber', INCOMPLETE: 'amber', NO_MAJOR_RISK_DETECTED: 'emerald' };

/** The headline says what the posture is made of: the counts of critical and high findings, never a grade. */
export function headline(m: Pick<Metrics, 'posture' | 'findings'>): string {
  const { CRITICAL: critical, HIGH: high } = m.findings.open;
  if (critical > 0 && high > 0) return `${plural(critical, 'constat critique', 'constats critiques')} et ${plural(high, 'élevé', 'élevés')} à traiter`;
  if (critical > 0) return `${plural(critical, 'constat critique', 'constats critiques')} à traiter`;
  if (high > 0) return `${plural(high, 'constat de sévérité élevée', 'constats de sévérité élevée')} à traiter`;
  if (m.posture === 'INCOMPLETE') return 'Aucun constat critique ou élevé, sur une analyse incomplète';
  if (m.posture === 'NO_MAJOR_RISK_DETECTED') return 'Aucun constat critique ou élevé';
  return 'Aucune donnée collectée pour l’instant';
}

export const SEVERITY_BAR: Record<Severity, string> = {
  CRITICAL: 'bg-rose-600 dark:bg-rose-500',
  HIGH: 'bg-orange-500 dark:bg-orange-400',
  MEDIUM: 'bg-amber-400 dark:bg-amber-300',
  LOW: 'bg-sky-400 dark:bg-sky-300',
  INFO: 'bg-slate-300 dark:bg-slate-500',
};

/** Open findings by severity, worst first, with the share of each: the bar under the headline. Severities with no finding are kept (with 0) so the legend never moves. */
export function severityParts(open: Record<Severity, number>) {
  const order: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO'];
  const total = order.reduce((sum, s) => sum + open[s], 0);
  return { total, parts: order.map((severity) => ({ severity, count: open[severity], share: total === 0 ? 0 : open[severity] / total })) };
}

/** How many controls concluded, out of all those run: the other half of the posture. */
export function controlTally(c: Metrics['controls']) {
  const inconclusive = c.notVerifiable + c.insufficientData + c.notRun + c.stale + c.collectionError;
  return { total: c.total, risk: c.risk, pass: c.pass, inconclusive, concluded: c.risk + c.pass };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Controls by topic

export type ControlRow = { ruleId: string; name: string; status: ControlStatus; category: string | null; scopeKey: string; scopeLabel?: string; affected: number; undetermined: number; detail: string | null };
export type Topic = 'MFA' | 'PRIVILEGE' | 'HYGIENE' | 'HYBRID';
export type TopicRisk = { ruleId: string; name: string; affected: number; scopes: string[] };

/**
 * What one topic's controls found. A rule run on two directories is one line, its counts added: the findings list filtered on that rule shows the same total
 * (duplicates included, which the link asks for). Lines are ordered by how many subjects they concern; the severity is the recommendations' business.
 */
export function topicView(controls: ControlRow[], topic: Topic) {
  const own = controls.filter((c) => c.category === topic);
  const risks = new Map<string, TopicRisk>();
  for (const c of own.filter((x) => x.status === 'RISK')) {
    const entry = risks.get(c.ruleId) ?? { ruleId: c.ruleId, name: c.name, affected: 0, scopes: [] };
    entry.affected += c.affected;
    if (c.scopeLabel && !entry.scopes.includes(c.scopeLabel)) entry.scopes.push(c.scopeLabel);
    risks.set(c.ruleId, entry);
  }
  return {
    risks: [...risks.values()].sort((a, b) => b.affected - a.affected || a.name.localeCompare(b.name, 'fr')),
    pass: own.filter((c) => c.status === 'PASS').map((c) => ({ name: c.name, scope: c.scopeLabel ?? null })),
    inconclusive: own.filter((c) => c.status !== 'RISK' && c.status !== 'PASS').length,
    total: own.length,
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// What could not be verified, grouped by what would unblock it

export type LimitReason = 'PERMISSION' | 'LICENSE' | 'ERROR' | 'STALE' | 'NOT_RUN' | 'PARTIAL' | 'NO_PROOF' | 'NOT_VERIFIABLE';
export const LIMIT_META: Record<LimitReason, { title: string; text: string; fix: 'connections' | null }> = {
  PERMISSION: { title: 'Une autorisation Microsoft manque', text: 'Sentinel n’a pas le droit de lire la donnée nécessaire. Accorder la permission permet à la prochaine collecte de conclure.', fix: 'connections' },
  LICENSE: { title: 'Une licence Microsoft est requise', text: 'La donnée n’existe que sur une offre Microsoft Entra ID P1 ou P2 que le tenant n’a pas.', fix: null },
  ERROR: { title: 'La dernière lecture a échoué', text: 'Rien ne peut être déduit d’une collecte en échec, ni risque ni absence de risque.', fix: 'connections' },
  STALE: { title: 'Les données sont trop anciennes', text: 'La dernière lecture complète dépasse le délai réglé : les contrôles ne concluent plus tant qu’une collecte n’aboutit pas.', fix: 'connections' },
  NOT_RUN: { title: 'La donnée n’a jamais été collectée', text: 'Le contrôle attend une première lecture de cette donnée.', fix: 'connections' },
  PARTIAL: { title: 'Une partie des comptes n’a pas pu être évaluée', text: 'Une information manquait sur certains comptes, ou la lecture était partielle. Le contrôle ne conclut ni au risque ni à son absence.', fix: null },
  NO_PROOF: { title: 'L’annuaire n’en garde pas la preuve', text: 'Active Directory ne dit pas si une MFA est imposée : elle dépend de vos VPN, RADIUS ou fournisseurs d’identité. Seule votre infrastructure peut le dire.', fix: null },
  NOT_VERIFIABLE: { title: 'Non vérifiable avec les données disponibles', text: CONTROL_META.NOT_VERIFIABLE.help, fix: null },
};
const ORDER: LimitReason[] = ['ERROR', 'STALE', 'PERMISSION', 'NOT_RUN', 'LICENSE', 'PARTIAL', 'NO_PROOF', 'NOT_VERIFIABLE'];

export function limitReason(status: ControlStatus, detail: string | null): LimitReason {
  if (status === 'COLLECTION_ERROR') return 'ERROR';
  if (status === 'STALE') return 'STALE';
  if (status === 'NOT_RUN') return 'NOT_RUN';
  if (status === 'INSUFFICIENT_DATA') return 'PARTIAL';
  if (detail === 'DENIED') return 'PERMISSION';
  if (detail === 'LICENSE_REQUIRED') return 'LICENSE';
  if (detail === 'NO_SOURCE_OF_PROOF') return 'NO_PROOF';
  return 'NOT_VERIFIABLE';
}

/** What a control's detail adds, in words: the dataset read partially, or the error of the collection. Unknown codes are shown as they are. */
function limitDetail(status: ControlStatus, detail: string | null): string | null {
  if (!detail) return null;
  if (status === 'COLLECTION_ERROR') return errorMessage(detail);
  if (status === 'STALE' || status === 'NOT_RUN' || status === 'INSUFFICIENT_DATA') return DATASET_LABEL[detail] ? `${status === 'INSUFFICIENT_DATA' ? 'Lecture partielle' : 'Donnée'} : ${DATASET_LABEL[detail]}` : null;
  return null;
}

export type LimitItem = { key: string; name: string; scope: string; undetermined: number | null; detail: string | null };
export function limitGroups(limited: Overview['limitedControls'], scopeLabels: Map<string, string>, undetermined?: Map<string, number>) {
  const groups = new Map<LimitReason, LimitItem[]>();
  for (const c of limited) {
    const reason = limitReason(c.status, c.detail);
    const key = `${c.ruleId}:${c.scopeKey}`;
    const list = groups.get(reason) ?? [];
    list.push({ key, name: c.name, scope: c.scopeKey === 'HYBRID' ? 'Cloud et local' : scopeLabels.get(c.scopeKey) ?? 'Environnement retiré', undetermined: undetermined?.get(key) ?? null, detail: limitDetail(c.status, c.detail) });
    groups.set(reason, list);
  }
  return ORDER.filter((r) => groups.has(r)).map((reason) => ({ reason, ...LIMIT_META[reason], items: groups.get(reason) as LimitItem[] }));
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Evolution

export const PERIODS = [{ days: 30, label: '30 j' }, { days: 90, label: '90 j' }, { days: 365, label: '1 an' }] as const;
/** Two analyses further apart than this are not joined: the time between them had no measure, and a line would invent one. */
export const GAP_DAYS = 3;
const DAY_MS = 86_400_000;

export type HistoryPoint = { day: string; metrics: Metrics };
export type SeriesPoint = { t: number; day: string; value: number };
export type Series = { points: SeriesPoint[]; segments: SeriesPoint[][]; gaps: Array<{ from: number; to: number }>; markers: Array<{ t: number; label: string }>; first: SeriesPoint | null; last: SeriesPoint | null; max: number };

const dayTime = (day: string) => Date.parse(`${day}T12:00:00`);

/** One indicator over time. A missing value (a rate that could not be computed) cuts the line like a missing day does: neither is drawn as a progression. */
export function series(history: HistoryPoint[], read: (m: Metrics) => number | null): Series {
  const points: SeriesPoint[] = [];
  const segments: SeriesPoint[][] = [];
  const gaps: Series['gaps'] = [];
  let previous: SeriesPoint | null = null;
  let broken = true;
  for (const h of history) {
    const value = read(h.metrics);
    if (value === null || value === undefined || Number.isNaN(value)) { broken = true; continue; }
    const point = { t: dayTime(h.day), day: h.day, value };
    if (previous && point.t - previous.t > GAP_DAYS * DAY_MS) { gaps.push({ from: previous.t, to: point.t }); broken = true; }
    if (broken) segments.push([point]);
    else segments[segments.length - 1].push(point);
    points.push(point);
    previous = point;
    broken = false;
  }
  return { points, segments, gaps, markers: environmentChanges(history), first: points[0] ?? null, last: points.at(-1) ?? null, max: points.reduce((m, p) => Math.max(m, p.value), 0) };
}

/** Where the number of connected directories changed: a jump there comes from the perimeter, not from the accounts. */
export function environmentChanges(history: HistoryPoint[]) {
  const markers: Series['markers'] = [];
  let before: number | null = null;
  for (const h of history) {
    const env = h.metrics.coverage?.environments;
    if (!env) continue;
    const count = env.entra + env.ad;
    if (before !== null && count !== before) {
      const diff = count - before;
      markers.push({ t: dayTime(h.day), label: diff > 0 ? `${plural(diff, 'annuaire connecté', 'annuaires connectés')}` : `${plural(-diff, 'annuaire retiré', 'annuaires retirés')}` });
    }
    before = count;
  }
  return markers;
}

/** A round ceiling for a count axis: 1, 2, 5 or 10 times a power of ten, so the top line reads as a number someone would write. */
export function niceMax(max: number): number {
  if (max <= 4) return Math.max(1, Math.ceil(max));
  const power = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map((f) => f * power).find((v) => v >= max) as number;
}

export const shortDay = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
