/**
 * What the connections page says about one environment. Three separate facts, never merged: the access (Microsoft's consent, or the agents that answer),
 * the last collection, and what a person has to do. Pure: everything comes from what the API recorded, and an access never counts as a collection.
 */
import { connectionHealth, errorMessage, type Connection, type DatasetStatus, type Run } from './sentinel';
import { ago, agentFleetStatus, fleetSummary, type FleetSummary } from './sentinel-agents';

export type Tone = 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';
export type NextAction = 'sync' | 'check' | 'deploy';
/** Something a person should know or do: what happened, what it means, what to do next. */
export type Issue = { key: string; tone: 'rose' | 'amber' | 'slate'; title: string; detail: string; next?: string; action?: NextAction };
export type Fact = { tone: Tone; value: string; detail?: string };
export type ConnectionView = { label: string; tone: Tone; live: boolean; access: Fact; issues: Issue[] };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const KEPT = 'Les constats existants sont conservés, sans être confirmés.';
const REFUSED = new Set(['WRITE_PERMISSION_PRESENT', 'UNEXPECTED_PERMISSION']);
/** The consent is missing, withdrawn, or its application removed from the tenant: retrying alone cannot help. */
const CONSENT = new Set(['CONSENT_REQUIRED']);
/** Temporary on Microsoft's side: waiting, then retrying, is the whole answer. */
const TEMPORARY = new Set(['GRAPH_UNAVAILABLE', 'RATE_LIMITED', 'TIMEOUT', 'RUN_TIMED_OUT', 'COLLECTION_FAILED']);

export const isLive = (c: Pick<Connection, 'syncStatus'>) => c.syncStatus === 'QUEUED' || c.syncStatus === 'RUNNING';

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Microsoft 365

/** A verification made since the last collection, and good: it replaces what that collection had found about the authorisation, not its outcome. */
const restored = (check: AccessCheck | null) => Boolean(check?.reachable && check.writePermissions.length === 0);

/** The authorisation as last read in Microsoft's token. Says nothing about whether the last collection worked. */
function microsoftAccess(c: Connection, required: number, check: AccessCheck | null): Fact {
  if (check?.reachable && check.writePermissions.length > 0) return { tone: 'rose', value: 'Refusée par Sentinel', detail: 'permission non prévue' };
  if (!restored(check) && c.lastErrorCode && CONSENT.has(c.lastErrorCode)) return { tone: 'rose', value: 'Absente ou retirée' };
  if (!restored(check) && c.lastErrorCode && REFUSED.has(c.lastErrorCode)) return { tone: 'rose', value: 'Refusée par Sentinel', detail: 'permission non prévue' };
  const missing = c.missingPermissions.length;
  if (missing > 0) return { tone: 'amber', value: 'Partielle', detail: `${plural(missing, 'permission manquante', 'permissions manquantes')} sur ${required}` };
  return { tone: 'emerald', value: 'Accordée', detail: 'lecture seule' };
}

function microsoftIssues(c: Connection, check: AccessCheck | null): Issue[] {
  const issues: Issue[] = [];
  const code = c.lastErrorCode;
  if (c.lastRunStatus === 'FAILED') {
    if (code && (CONSENT.has(code) || REFUSED.has(code)) && restored(check)) {
      issues.push({ key: 'failed', tone: 'amber', title: 'Autorisation rétablie, collecte à relancer', detail: `La dernière collecte avait échoué faute d’autorisation. ${KEPT}`, action: 'sync' });
    } else if (code && CONSENT.has(code)) {
      issues.push({ key: 'consent', tone: 'rose', title: 'Microsoft n’autorise plus Sentinel', detail: `${errorMessage(code)} ${KEPT}`, next: 'Accordez à nouveau le consentement dans Entra (Applications d’entreprise > Humely Sentinel > Autorisations), puis vérifiez l’autorisation. Si l’application n’y figure plus, déconnectez cet environnement et reconnectez-le.', action: 'check' });
    } else if (code && REFUSED.has(code)) {
      issues.push({ key: 'refused', tone: 'rose', title: 'Collecte refusée : permission non prévue', detail: `${errorMessage(code)} ${KEPT}`, next: 'Une fois la permission retirée, vérifiez l’autorisation puis relancez une collecte.', action: 'check' });
    } else {
      issues.push({ key: 'failed', tone: 'rose', title: 'La dernière collecte a échoué', detail: `${errorMessage(code)} ${KEPT}`.trim(), action: !code || TEMPORARY.has(code) ? 'sync' : 'check' });
    }
  }
  if (c.missingPermissions.length > 0 && !(code && CONSENT.has(code) && !restored(check))) {
    issues.push({ key: 'permissions', tone: 'amber', title: plural(c.missingPermissions.length, 'permission n’est pas accordée', 'permissions ne sont pas accordées'), detail: `${c.missingPermissions.join(', ')}. Les contrôles qui en dépendent restent non vérifiables.`, next: 'Accordez-les dans Entra (Applications d’entreprise > Humely Sentinel > Autorisations), puis vérifiez l’autorisation.', action: 'check' });
  }
  if (c.stale && c.lastRunStatus !== 'FAILED') {
    issues.push({ key: 'stale', tone: 'amber', title: 'Les données sont trop anciennes', detail: 'Les contrôles ne concluent plus sur cet environnement.', next: c.autoSyncEnabled ? 'Lancez une collecte.' : 'La collecte quotidienne est désactivée : réactivez-la, ou lancez une collecte.', action: 'sync' });
  }
  if (!c.lastRunStatus && !c.lastSuccessAt) issues.push({ key: 'first', tone: 'slate', title: 'Aucune collecte n’a encore eu lieu', detail: 'L’accès est établi, mais aucune donnée n’a été lue.', action: 'sync' });
  return issues;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Active Directory

const answering = (fleet: FleetSummary) => fleet.ONLINE + fleet.ERROR;
const enrolled = (fleet: FleetSummary) => answering(fleet) + fleet.OFFLINE;
const lastContact = (c: Connection) => c.agents.filter((a) => a.status === 'ACTIVE' && a.lastSeenAt).map((a) => a.lastSeenAt as string).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null;

/** Whether the agents reach Humely. An enrolled agent is not an agent that answers, and neither is a collection. */
function agentAccess(c: Connection, fleet: FleetSummary, now: number): Fact {
  if (enrolled(fleet) === 0) return { tone: 'slate', value: fleet.PENDING > 0 ? 'En attente d’enrôlement' : 'Aucun agent' };
  const seen = lastContact(c);
  const detail = seen ? `dernier contact ${ago(seen, now)}` : undefined;
  const up = answering(fleet);
  if (up === 0) return { tone: 'amber', value: fleet.OFFLINE > 1 ? `${fleet.OFFLINE} agents hors ligne` : 'Agent hors ligne', detail };
  return { tone: fleet.ONLINE > 0 ? 'emerald' : 'rose', value: `${up} sur ${enrolled(fleet)} en contact`, detail };
}

function agentIssues(c: Connection, fleet: FleetSummary, now: number): Issue[] {
  const issues: Issue[] = [];
  const waiting = (c.enrollmentKeys ?? []).filter((k) => k.state === 'ACTIVE' && k.usedCount < k.maxUses);
  if (enrolled(fleet) === 0) {
    if (c.lastSuccessAt) issues.push({ key: 'no-agent', tone: 'rose', title: 'Plus aucun agent actif', detail: `Aucune nouvelle donnée ne peut arriver de ce domaine. ${KEPT}`, next: 'Déployez un agent sur un ou deux serveurs membres du domaine.', action: 'deploy' });
    else if (waiting.length > 0 || fleet.PENDING > 0) issues.push({ key: 'awaiting', tone: 'slate', title: 'En attente de l’installation de l’agent', detail: 'Le déploiement est préparé, mais aucune machine ne s’est encore enrôlée. Elle apparaîtra ici dès que Humely l’aura acceptée.' });
    else issues.push({ key: 'setup', tone: 'slate', title: 'Étape suivante : déployer l’agent', detail: 'La connexion est créée, mais aucune donnée n’arrive tant qu’un agent n’est pas installé sur un ou deux serveurs membres du domaine.', action: 'deploy' });
    return issues;
  }
  if (answering(fleet) === 0) {
    issues.push({ key: 'offline', tone: 'amber', title: 'Aucun agent ne donne signe de vie', detail: `${fleet.OFFLINE > 1 ? 'Machines éteintes, tâches arrêtées' : 'Machine éteinte, tâche arrêtée'} ou réseau coupé. Aucune nouvelle collecte ne peut arriver${c.stale ? ', et les données sont déjà trop anciennes pour que les contrôles concluent' : ''}.`, next: 'Vérifiez sur la machine l’état de l’agent et sa sortie HTTPS vers Humely : la commande de diagnostic est dans le détail de l’agent.' });
  }
  // The agent reads the directory before it opens a collection: a reading that fails is known only from its heartbeat, the last run stays the good one.
  const failing = c.agents.filter((a) => agentFleetStatus(a, now) === 'ERROR');
  if (c.lastRunStatus === 'FAILED') {
    issues.push({ key: 'failed', tone: 'rose', title: 'La dernière collecte a échoué', detail: `${errorMessage(c.lastErrorCode)} ${KEPT}`.trim(), next: 'L’agent réessaie de lui-même. Si l’échec persiste, lancez son diagnostic sur la machine.' });
  } else if (failing.length > 0) {
    const alone = fleet.ONLINE === 0;
    issues.push({ key: 'agent-error', tone: alone ? 'rose' : 'amber', title: failing.length > 1 ? `${failing.length} agents signalent une erreur` : `${failing[0].hostname ?? failing[0].name} signale une erreur`, detail: `${errorMessage(failing[0].health?.lastError)}${alone ? ' Aucun autre agent ne prend le relais.' : ''}` });
  }
  // Nobody answers: the old data is the consequence, said in that same notice.
  if (c.stale && c.lastRunStatus !== 'FAILED' && answering(fleet) > 0) issues.push({ key: 'stale', tone: 'amber', title: 'Les données sont trop anciennes', detail: 'Les contrôles ne concluent plus sur ce domaine : aucune collecte récente n’a abouti.' });
  if (!c.lastRunStatus && !c.lastSuccessAt && fleet.ONLINE > 0) issues.push({ key: 'first', tone: 'slate', title: 'En attente de la première collecte', detail: 'L’agent est enrôlé. Il lit l’annuaire puis envoie ses résultats de lui-même : Humely ne peut pas lui envoyer de commande.' });
  return issues;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------

/** The single status of the header. The shared collection status (connectionHealth) unless the access itself explains more: "up to date" is never said of a domain nobody can read any more. */
export function connectionView(c: Connection, now: number, requiredPermissions: number, check: AccessCheck | null = null): ConnectionView {
  const live = isLive(c);
  const health = connectionHealth(c);
  const fleet = c.kind === 'AD' ? fleetSummary(c.agents, now) : null;
  const access = fleet ? agentAccess(c, fleet, now) : microsoftAccess(c, requiredPermissions, check);
  const issues = live ? [] : fleet ? agentIssues(c, fleet, now) : microsoftIssues(c, check);
  if (!live && c.lastRunStatus === 'PARTIAL' && c.lastErrorCode) issues.push({ key: 'analysis', tone: 'amber', title: 'La dernière collecte n’a pas pu être exploitée en entier', detail: errorMessage(c.lastErrorCode) });
  const base = { live, access, issues };

  if (live) return { ...base, label: c.syncStatus === 'QUEUED' ? 'Collecte en attente' : 'Collecte en cours', tone: 'violet' };
  const has = (key: string) => issues.some((i) => i.key === key);
  if (has('setup')) return { ...base, label: 'Agent à déployer', tone: 'slate' };
  if (has('awaiting')) return { ...base, label: 'Installation en attente', tone: 'slate' };
  if (has('no-agent')) return { ...base, label: 'Aucun agent', tone: 'rose' };
  if (has('consent')) return { ...base, label: 'Autorisation retirée', tone: 'rose' };
  if (has('refused')) return { ...base, label: 'Collecte refusée', tone: 'rose' };
  if (has('offline')) return { ...base, label: 'Agent hors ligne', tone: 'amber' };
  if (issues.some((i) => i.key === 'agent-error' && i.tone === 'rose')) return { ...base, label: 'Agent en erreur', tone: 'rose' };
  return { ...base, label: health.label, tone: health.tone as Tone };
}

/** The datasets of the last collection that were not read in full, and those that were. */
export function datasetGaps(c: Pick<Connection, 'coverage'>): { total: number; gaps: Array<{ key: string; status: DatasetStatus }> } {
  const entries = Object.entries(c.coverage ?? {});
  return { total: entries.length, gaps: entries.filter(([, d]) => d.status !== 'COMPLETE').map(([key, d]) => ({ key, status: d.status })) };
}

/** Accounts read by the last collection; null when it did not read them all (a count that is not one is not shown). */
export function accountsRead(c: Pick<Connection, 'coverage' | 'kind'>): number | null {
  const dataset = c.coverage?.[c.kind === 'AD' ? 'adUsers' : 'users'];
  return dataset?.status === 'COMPLETE' && typeof dataset.count === 'number' ? dataset.count : null;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// The last days of collection, from the recorded runs

/** GET /sentinel/connections/:id/runs returns at most this many runs, the most recent first. */
export const RUNS_RETURNED = 25;
export type DayState = 'received' | 'partial' | 'failed' | 'live' | 'none' | 'before';
export type CollectionDay = { key: string; date: Date; state: DayState; runs: number };
const DAY_RANK: Record<DayState, number> = { received: 4, partial: 3, live: 2, failed: 1, none: 0, before: 0 };
const RUN_DAY: Record<Run['status'], DayState> = { SUCCEEDED: 'received', PARTIAL: 'partial', FAILED: 'failed', QUEUED: 'live', RUNNING: 'live' };
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * One entry per calendar day, oldest first: what reached Humely that day (the best outcome: a failure followed by a success is a day with data). A day without
 * any run is "none", a day before the connection existed is "before". When the API's page of runs does not go back far enough, the days it cannot speak for are left out.
 */
export function collectionDays(runs: Array<Pick<Run, 'status' | 'startedAt' | 'finishedAt' | 'createdAt'>>, createdAt: string, now: number, days = 14): CollectionDay[] {
  const at = (r: (typeof runs)[number]) => new Date(r.finishedAt ?? r.startedAt ?? r.createdAt);
  const byDay = new Map<string, { state: DayState; runs: number }>();
  for (const run of runs) {
    const key = dayKey(at(run));
    const known = byDay.get(key);
    const state = RUN_DAY[run.status];
    byDay.set(key, { state: known && DAY_RANK[known.state] >= DAY_RANK[state] ? known.state : state, runs: (known?.runs ?? 0) + 1 });
  }
  const created = dayKey(new Date(createdAt));
  const oldest = runs.length >= RUNS_RETURNED ? dayKey(at(runs[runs.length - 1])) : null;
  const today = new Date(now);
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i));
    const key = dayKey(date);
    const found = byDay.get(key);
    return { key, date, state: found?.state ?? (key < created ? 'before' : 'none'), runs: found?.runs ?? 0 } satisfies CollectionDay;
  }).filter((d) => !oldest || d.key >= oldest);
}

/** "Data received 12 days out of 14": only over the days the connection existed. */
export function daysWithData(days: CollectionDay[]): { received: number; total: number } {
  const counted = days.filter((d) => d.state !== 'before');
  return { received: counted.filter((d) => d.state === 'received' || d.state === 'partial').length, total: counted.length };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// All environments together

export type ConnectionsSummary = {
  /** Accounts of the environments that were read in full; `null` count: not known, never shown as 0. */
  parts: Array<{ id: string; label: string; kind: Connection['kind']; count: number | null }>;
  accounts: number;
  oldest: { label: string; at: string } | null;
  attention: Array<{ id: string; label: string; status: string }>;
};
export function connectionsSummary(connections: Connection[], now: number, requiredPermissions: number): ConnectionsSummary {
  const parts = connections.map((c) => ({ id: c.id, label: c.label, kind: c.kind, count: accountsRead(c) }));
  const dated = connections.filter((c) => c.lastSuccessAt).sort((a, b) => Date.parse(a.lastSuccessAt as string) - Date.parse(b.lastSuccessAt as string));
  const attention = connections.flatMap((c) => {
    const v = connectionView(c, now, requiredPermissions);
    return v.issues.some((i) => i.tone !== 'slate' || i.action) ? [{ id: c.id, label: c.label, status: v.label }] : [];
  });
  return { parts, accounts: parts.reduce((sum, p) => sum + (p.count ?? 0), 0), oldest: dated[0] ? { label: dated[0].label, at: dated[0].lastSuccessAt as string } : null, attention };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// "Verify the authorisation"

export type AccessCheck = { reachable: boolean; missing: string[]; writePermissions: string[]; errorCode: string | null };
export function checkResult(check: AccessCheck): { tone: 'emerald' | 'amber' | 'rose'; text: string } {
  if (!check.reachable) return { tone: 'rose', text: `Vérification impossible. ${errorMessage(check.errorCode)}`.trim() };
  // The API lists here every permission outside Sentinel's allow-list: the next collection would refuse to run (permissionRefusal).
  if (check.writePermissions.length > 0) return { tone: 'rose', text: `Permission non prévue : ${check.writePermissions.join(', ')}. Sentinel refusera de collecter tant qu’elle n’est pas retirée dans Entra.` };
  if (check.missing.length > 0) return { tone: 'amber', text: `Microsoft répond, mais il manque : ${check.missing.join(', ')}.` };
  return { tone: 'emerald', text: 'Microsoft répond et toutes les permissions de lecture sont accordées. Cela ne lance pas de collecte.' };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Settings

export type SentinelSettings = { inactivityDays: number; staleAfterHours: number; retentionDays: number };
/** Same bounds as the API (SettingsBody), which checks again. */
export const SETTINGS_BOUNDS: Record<keyof SentinelSettings, { min: number; max: number }> = { inactivityDays: { min: 30, max: 730 }, staleAfterHours: { min: 24, max: 720 }, retentionDays: { min: 30, max: 1825 } };
export function settingsErrors(values: SentinelSettings): Partial<Record<keyof SentinelSettings, string>> {
  const errors: Partial<Record<keyof SentinelSettings, string>> = {};
  for (const key of Object.keys(SETTINGS_BOUNDS) as Array<keyof SentinelSettings>) {
    const { min, max } = SETTINGS_BOUNDS[key];
    if (!Number.isInteger(values[key]) || values[key] < min || values[key] > max) errors[key] = `Un nombre entier entre ${min} et ${max}.`;
  }
  return errors;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------
// Return from Microsoft

export type MicrosoftReturn = { kind: 'connected' } | { kind: 'error'; code: string };
export function microsoftReturn(search: string): MicrosoftReturn | null {
  const params = new URLSearchParams(search);
  const code = params.get('error');
  if (code) return { kind: 'error', code: /^[A-Z_]{1,60}$/.test(code) ? code : 'UNKNOWN_RETURN' };
  return params.get('connected') ? { kind: 'connected' } : null;
}
