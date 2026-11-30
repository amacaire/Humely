import { describe, expect, it } from 'vitest';
import { buildIntegrationsSummary, directoryState, environmentState, reportDigest, type DirectoryConnectionData } from './integrations-status';
import type { Connection } from './sentinel';

const directory = (over: Partial<DirectoryConnectionData> = {}): DirectoryConnectionData => ({
  id: 'd1', tenantId: 'tenant', tenantName: 'Acme', syncStatus: 'IDLE', connectedAt: '2026-11-01T10:00:00Z', lastSyncAt: '2026-11-20T10:00:00Z', lastSyncStatus: 'COMPLETED', lastSyncErrorCode: null,
  autoSyncEnabled: true, autoSyncIntervalHours: 24, nextAutoSyncAt: null, importedCount: 12, ...over,
});

const environment = (over: Partial<Connection> = {}): Connection => ({
  id: 'e1', kind: 'ENTRA', label: 'Humely', syncStatus: 'IDLE', lastRunAt: '2026-11-20T10:00:00Z', lastRunStatus: 'SUCCEEDED', lastErrorCode: null, lastSuccessAt: '2026-11-20T10:00:00Z', stale: false, coverage: {},
  status: 'ACTIVE', tenantId: 'tenant', domainName: null, grantedPermissions: [], missingPermissions: [], syncStartedAt: null, baselineAt: null, autoSyncEnabled: true, createdAt: '2026-11-01T10:00:00Z', agents: [], ...over,
} as Connection);

describe('directoryState', () => {
  it('is synced when the last sync completed', () => expect(directoryState(directory())).toMatchObject({ key: 'synced', tone: 'ok', attention: false }));
  it('asks to renew the grant before anything else', () => expect(directoryState(directory({ authStatus: 'REAUTH_REQUIRED', syncStatus: 'RUNNING', lastSyncStatus: 'FAILED' }))).toMatchObject({ key: 'reauth', tone: 'attention', attention: true }));
  it('is running while a sync runs, and while the page has just started one', () => {
    expect(directoryState(directory({ syncStatus: 'RUNNING' })).key).toBe('running');
    expect(directoryState(directory(), true).key).toBe('running');
  });
  it('shows a failure in red', () => expect(directoryState(directory({ lastSyncStatus: 'FAILED' }))).toMatchObject({ key: 'failed', tone: 'error', attention: true }));
  it('says the import is still to finish when nobody was imported and nothing ever ran', () => expect(directoryState(directory({ importedCount: 0, lastSyncAt: null, lastSyncStatus: null }))).toMatchObject({ key: 'to-finish', attention: true }));
  it('does not call an empty but completed sync "to finish"', () => expect(directoryState(directory({ importedCount: 0 })).key).toBe('synced'));
  it('is never synced when imported people exist but no sync date does', () => expect(directoryState(directory({ lastSyncAt: null, lastSyncStatus: null })).key).toBe('never'));
});

describe('environmentState', () => {
  it('is complete and fine after a successful collection', () => expect(environmentState(environment())).toMatchObject({ tone: 'ok', attention: false, gaps: [] }));
  it('explains "never collected" as an identified environment, not as an error', () => {
    const state = environmentState(environment({ lastSuccessAt: null, lastRunStatus: null, lastRunAt: null }));
    expect(state).toMatchObject({ tone: 'neutral', attention: false });
    expect(state.detail).toContain('aucune collecte');
  });
  it('says an Active Directory without agent cannot receive anything', () => {
    expect(environmentState(environment({ kind: 'AD', lastSuccessAt: null, lastRunStatus: null, agents: [] })).detail).toContain('Aucun agent');
  });
  it('lists only the incomplete datasets of a partial collection, with the reason', () => {
    const state = environmentState(environment({ lastRunStatus: 'PARTIAL', coverage: { users: { status: 'COMPLETE' }, caPolicies: { status: 'LICENSE_REQUIRED' }, roles: { status: 'DENIED' } } }));
    expect(state).toMatchObject({ tone: 'attention', attention: true });
    expect(state.gaps.map((g) => g.status)).toEqual(['Licence requise', 'Permission manquante']);
    expect(state.gaps).toHaveLength(2);
  });
  it('shows a failed collection with its error message', () => {
    const state = environmentState(environment({ lastRunStatus: 'FAILED', lastErrorCode: 'TIMEOUT' }));
    expect(state).toMatchObject({ tone: 'error', attention: true });
    expect(state.detail).toContain('pas répondu');
  });
  it('flags stale data and missing permissions', () => {
    expect(environmentState(environment({ stale: true })).tone).toBe('attention');
    expect(environmentState(environment({ missingPermissions: ['Reports.Read.All'] })).attention).toBe(true);
  });
});

describe('buildIntegrationsSummary', () => {
  const dir = (id: string, state: ReturnType<typeof directoryState>, importedCount = 5) => ({ id, name: `Dir ${id}`, providerLabel: 'Microsoft 365', state, importedCount });
  it('is empty when nothing is connected', () => expect(buildIntegrationsSummary({ directories: [], environments: [] })).toMatchObject({ empty: true, attention: [] }));
  it('counts what is healthy and lists what needs a person, with an anchor to the row', () => {
    const summary = buildIntegrationsSummary({
      directories: [dir('a', directoryState(directory())), dir('b', directoryState(directory({ lastSyncStatus: 'FAILED' })), 3)],
      environments: [{ id: 'e', label: 'Humely', state: environmentState(environment()) }, { id: 'f', label: 'AD', state: environmentState(environment({ lastRunStatus: 'FAILED', lastErrorCode: 'TIMEOUT' })) }],
    });
    expect(summary).toMatchObject({ empty: false, directories: 2, directoriesHealthy: 1, imported: 8, environments: 2, environmentsHealthy: 1 });
    expect(summary.attention.map((a) => a.anchor)).toEqual(['dir-b', 'env-f']);
    expect(summary.attention.every((a) => a.tone === 'error')).toBe(true);
  });
  it('leaves unreadable environments out instead of counting them as fine', () => {
    const summary = buildIntegrationsSummary({ directories: [dir('a', directoryState(directory()))], environments: null });
    expect(summary).toMatchObject({ environments: 0, environmentsHealthy: 0, empty: false });
  });
  it('does not raise a running or never-synced directory as a problem', () => {
    const summary = buildIntegrationsSummary({ directories: [dir('a', directoryState(directory(), true)), dir('b', directoryState(directory({ lastSyncAt: null, lastSyncStatus: null })))], environments: [] });
    expect(summary.attention).toEqual([]);
  });
});

describe('reportDigest', () => {
  it('counts reports per mailbox and keeps the latest date', () => {
    expect(reportDigest([{ source: 'OUTLOOK', createdAt: '2026-11-01T00:00:00Z' }, { source: 'GMAIL', createdAt: '2026-11-03T00:00:00Z' }, { source: 'OUTLOOK', createdAt: '2026-11-02T00:00:00Z' }])).toEqual({ total: 3, outlook: 2, gmail: 1, lastAt: '2026-11-03T00:00:00Z' });
  });
  it('is empty without reports', () => expect(reportDigest([])).toEqual({ total: 0, outlook: 0, gmail: 0, lastAt: null }));
});
