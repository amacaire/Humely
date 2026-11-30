// What the Integrations page says about each connection, derived ONLY from what the API really returns — never invented.
// Directory connections (Microsoft 365, Google Workspace) only know: a sync is running or not, the last sync completed or failed, and (Google)
// whether the administrator's grant must be renewed. Sentinel environments know their last collection and, per dataset, whether it was complete.
// Pure functions: the screens only render them, and the tests pin every rule.

import { tr } from './i18n';
import { DATASET_LABEL, DATASET_META, connectionHealth, errorMessage, type Connection as SentinelConnection } from './sentinel';

/** neutral = nothing to do · ok = working · busy = in progress · attention = something to do · error = something failed. */
export type Tone = 'neutral' | 'ok' | 'busy' | 'attention' | 'error';

/** What the API returns for one connected directory (Google adds `domain`, `authorizedEmail` and `authStatus`). */
export type DirectoryConnectionData = {
  id: string;
  tenantId: string;
  tenantName: string | null;
  syncStatus: string;
  connectedAt: string;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastSyncErrorCode: string | null;
  autoSyncEnabled: boolean;
  autoSyncIntervalHours: number;
  nextAutoSyncAt: string | null;
  importedCount: number;
  domain?: string;
  authorizedEmail?: string | null;
  authStatus?: 'OK' | 'REAUTH_REQUIRED';
};

export type DirectoryStateKey = 'reauth' | 'running' | 'failed' | 'to-finish' | 'never' | 'synced';
export type DirectoryState = { key: DirectoryStateKey; tone: Tone; label: string; attention: boolean };

/**
 * One state per connection, the first rule that applies:
 * a grant to renew (nothing can run) → a sync running → a failed last sync → connected but nobody imported yet → never synced → synced.
 * `running` is true while the page itself has just started a sync that the connection does not report yet.
 */
export function directoryState(connection: DirectoryConnectionData, running = false): DirectoryState {
  if (connection.authStatus === 'REAUTH_REQUIRED') return { key: 'reauth', tone: 'attention', label: tr('Reconnexion requise'), attention: true };
  if (running || connection.syncStatus === 'RUNNING') return { key: 'running', tone: 'busy', label: tr('Synchronisation en cours'), attention: false };
  if (connection.lastSyncStatus === 'FAILED') return { key: 'failed', tone: 'error', label: tr('Dernière synchronisation échouée'), attention: true };
  if (connection.importedCount === 0 && !connection.lastSyncAt) return { key: 'to-finish', tone: 'attention', label: tr('Connecté · import à finaliser'), attention: true };
  if (!connection.lastSyncAt) return { key: 'never', tone: 'neutral', label: tr('Jamais synchronisé'), attention: false };
  return { key: 'synced', tone: 'ok', label: tr('Synchronisé'), attention: false };
}

export type EnvironmentGap = { key: string; label: string; status: string };
export type EnvironmentState = {
  tone: Tone;
  label: string;
  attention: boolean;
  /** One sentence that says what the status means for THIS environment. */
  detail: string;
  /** The datasets of the last collection that are not complete, with why (only when there is something to say). */
  gaps: EnvironmentGap[];
  /** Permissions Humely asked for and the administrator has not granted (read-only permissions). */
  missingPermissions: string[];
};

/** Sentinel names its tones by colour; this page speaks in meanings. */
const TONE_OF: Record<string, Tone> = { violet: 'busy', rose: 'error', slate: 'neutral', amber: 'attention', emerald: 'ok', orange: 'attention', sky: 'neutral' };

/** The state of one observed environment (a Microsoft 365 tenant or an Active Directory domain), from the last collection. */
export function environmentState(connection: SentinelConnection): EnvironmentState {
  const health = connectionHealth(connection);
  const tone = TONE_OF[health.tone] ?? 'neutral';
  const gaps = Object.entries(connection.coverage ?? {})
    .filter(([, dataset]) => dataset.status !== 'COMPLETE')
    .map(([key, dataset]) => ({ key, label: tr(DATASET_LABEL[key] ?? key), status: tr(DATASET_META[dataset.status]?.label ?? dataset.status) }));
  const missingPermissions = connection.missingPermissions ?? [];
  const live = connection.syncStatus === 'QUEUED' || connection.syncStatus === 'RUNNING';
  const failed = connection.lastRunStatus === 'FAILED';
  const never = !connection.lastSuccessAt;
  const partial = !live && !failed && !never && !connection.stale && connection.lastRunStatus === 'PARTIAL';

  let detail: string;
  if (live) detail = tr('La collecte est en cours.');
  else if (failed) detail = connection.lastErrorCode ? errorMessage(connection.lastErrorCode) : tr('La dernière collecte a échoué.');
  else if (never) detail = connection.kind === 'AD' && connection.agents.length === 0 ? tr('Aucun agent n’est enrôlé : aucune donnée ne peut arriver.') : tr('Environnement identifié : aucune collecte n’a encore eu lieu.');
  else if (connection.stale) detail = tr('Les dernières données sont trop anciennes : les contrôles ne concluent plus sur cet environnement.');
  else if (partial) detail = tr('{count, plural, one {# donnée n’a pas pu être collectée en entier} other {# données n’ont pas pu être collectées en entier}}.', { count: gaps.length });
  else detail = tr('La dernière collecte est complète.');

  const attention = tone === 'attention' || tone === 'error' || missingPermissions.length > 0;
  return { tone, label: tr(health.label), attention, detail, gaps: partial ? gaps : [], missingPermissions };
}

export type AttentionItem = { id: string; anchor: string; title: string; detail: string; tone: 'attention' | 'error' };
export type IntegrationsSummary = {
  /** Nothing is connected anywhere: the page shows its onboarding instead of figures. */
  empty: boolean;
  directories: number;
  directoriesHealthy: number;
  imported: number;
  environments: number;
  environmentsHealthy: number;
  attention: AttentionItem[];
};

export type SummaryInput = {
  directories: Array<{ id: string; name: string; providerLabel: string; state: DirectoryState; importedCount: number; errorDetail?: string }>;
  /** Null when the environments cannot be read (no permission, or an error): they are then left out, never counted as zero problems. */
  environments: Array<{ id: string; label: string; state: EnvironmentState }> | null;
};

const DIRECTORY_ATTENTION: Record<DirectoryStateKey, (name: string) => { title: string; detail: string } | null> = {
  reauth: (name) => ({ title: tr('{name} : reconnexion requise', { name }), detail: tr('L’autorisation donnée à Humely doit être renouvelée pour que la synchronisation reprenne.') }),
  failed: (name) => ({ title: tr('{name} : la dernière synchronisation a échoué', { name }), detail: tr('Relancez-la, ou consultez le message d’erreur de la connexion.') }),
  'to-finish': (name) => ({ title: tr('{name} : choisissez les collaborateurs à importer', { name }), detail: tr('L’annuaire est relié, mais personne n’a encore été importé.') }),
  running: () => null,
  never: () => null,
  synced: () => null,
};

/** The figures of the page header and the list of what needs a person — all from the connections themselves. */
export function buildIntegrationsSummary(input: SummaryInput): IntegrationsSummary {
  const attention: AttentionItem[] = [];
  for (const directory of input.directories) {
    const entry = DIRECTORY_ATTENTION[directory.state.key](directory.name);
    if (entry) attention.push({ id: directory.id, anchor: `dir-${directory.id}`, title: entry.title, detail: directory.errorDetail ?? entry.detail, tone: directory.state.tone === 'error' ? 'error' : 'attention' });
  }
  for (const env of input.environments ?? []) {
    if (!env.state.attention) continue;
    const permissions = env.state.missingPermissions.length > 0 ? ` ${tr('{count, plural, one {# permission n’est pas accordée.} other {# permissions ne sont pas accordées.}}', { count: env.state.missingPermissions.length })}` : '';
    attention.push({ id: env.id, anchor: `env-${env.id}`, title: `${env.label} : ${env.state.label.toLocaleLowerCase('fr')}`, detail: `${env.state.detail.replace(/ ?:$/, '.')}${permissions}`, tone: env.state.tone === 'error' ? 'error' : 'attention' });
  }
  const environments = input.environments ?? [];
  return {
    empty: input.directories.length === 0 && environments.length === 0,
    directories: input.directories.length,
    directoriesHealthy: input.directories.filter((d) => d.state.key === 'synced' || d.state.key === 'running').length,
    imported: input.directories.reduce((sum, d) => sum + d.importedCount, 0),
    environments: environments.length,
    environmentsHealthy: environments.filter((e) => e.state.tone === 'ok' || e.state.tone === 'busy').length,
    attention,
  };
}

/** The messages of a mailbox button for the page: how many real reports came in and when the last one did (the API lists real reports only). */
export type ReportSource = 'OUTLOOK' | 'GMAIL' | 'OTHER';
export function reportDigest(reports: Array<{ source: ReportSource; createdAt: string }>): { total: number; outlook: number; gmail: number; lastAt: string | null } {
  let lastAt: string | null = null;
  for (const report of reports) if (!lastAt || report.createdAt > lastAt) lastAt = report.createdAt;
  return { total: reports.length, outlook: reports.filter((r) => r.source === 'OUTLOOK').length, gmail: reports.filter((r) => r.source === 'GMAIL').length, lastAt };
}
