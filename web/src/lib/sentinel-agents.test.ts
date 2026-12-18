import { describe, expect, it } from 'vitest';
import {
  agentFleetStatus, ago, awaitingEnrollment, compareVersions, defaultDraft, DEPLOYMENT_MODES, draftBody, draftErrors, fleetSummary, formatBytes, freePlaces, isDailyAgent,
  installerOffer, MODE_META, PACKAGE_FOLDER, revocationLabel, sha256Hex, sortFleet, updateAvailable, type Agent, type AgentRelease, type EnrollmentKey,
} from './sentinel-agents';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const minutes = (m: number) => new Date(NOW - m * 60_000).toISOString();
const agent = (over: Partial<Agent> = {}): Agent => ({ id: crypto.randomUUID(), name: 'SRV-01', status: 'ACTIVE', enrolledAt: minutes(600), enrollmentExpiresAt: null, lastSeenAt: minutes(10), agentVersion: '1.2.0', health: { lastError: null }, revokedAt: null, ...over });
const release: AgentRelease = { available: true, version: '1.3.0', publishedAt: minutes(60), runtime: 'node v24.24.0', platform: 'win-x64', minimumOs: null, authenticode: false, signedBy: 'release-2026-12', files: [], package: { name: 'p.zip', size: 1 } };

describe('agent fleet status', () => {
  it('is derived from what Humely recorded, never assumed', () => {
    expect(agentFleetStatus(agent(), NOW)).toBe('ONLINE');
    expect(agentFleetStatus(agent({ health: { lastError: 'AD_UNREACHABLE' } }), NOW)).toBe('ERROR');
    expect(agentFleetStatus(agent({ lastSeenAt: minutes(151) }), NOW)).toBe('OFFLINE');
    expect(agentFleetStatus(agent({ lastSeenAt: minutes(149) }), NOW)).toBe('ONLINE');
    expect(agentFleetStatus(agent({ status: 'PENDING', lastSeenAt: null }), NOW)).toBe('PENDING');
    expect(agentFleetStatus(agent({ lastSeenAt: null }), NOW)).toBe('PENDING');
    expect(agentFleetStatus(agent({ status: 'REVOKED', revokedAt: minutes(5) }), NOW)).toBe('REVOKED');
  });

  it('an agent silent for too long is offline even if its last report was an error', () => {
    expect(agentFleetStatus(agent({ lastSeenAt: minutes(300), health: { lastError: 'NETWORK' } }), NOW)).toBe('OFFLINE');
  });

  it('agents before 1.2 report daily: not offline after a few hours', () => {
    expect(isDailyAgent('1.1.0')).toBe(true);
    expect(isDailyAgent('1.2.0')).toBe(false);
    expect(isDailyAgent(null)).toBe(false);
    expect(agentFleetStatus(agent({ agentVersion: '1.1.0', lastSeenAt: minutes(20 * 60) }), NOW)).toBe('ONLINE');
    expect(agentFleetStatus(agent({ agentVersion: '1.1.0', lastSeenAt: minutes(27 * 60) }), NOW)).toBe('OFFLINE');
  });

  it('summarises and sorts: problems first, revoked last; revoked agents take no place', () => {
    const agents = [agent({ name: 'ok' }), agent({ name: 'err', health: { lastError: 'X' } }), agent({ name: 'gone', status: 'REVOKED', revokedAt: minutes(1) }), agent({ name: 'off', lastSeenAt: minutes(999) })];
    const summary = fleetSummary(agents, NOW);
    expect(summary).toEqual({ ONLINE: 1, ERROR: 1, OFFLINE: 1, PENDING: 0, REVOKED: 1, live: 3 });
    expect(sortFleet(agents, NOW).map((a) => a.name)).toEqual(['err', 'off', 'ok', 'gone']);
    expect(freePlaces(agents)).toBe(7);
    expect(freePlaces(Array.from({ length: 12 }, () => agent()))).toBe(0);
  });

  it('says why an agent was revoked', () => {
    expect(revocationLabel('REPLACED')).toMatch(/réinstallation/);
    expect(revocationLabel('UNINSTALLED')).toMatch(/désinstallé/);
    expect(revocationLabel('SOMETHING_NEW')).toBe('révoqué');
    expect(revocationLabel(null)).toBe('révoqué');
  });

  it('tells ages honestly', () => {
    expect(ago(null, NOW)).toBe('jamais');
    expect(ago(minutes(0.5), NOW)).toBe('il y a moins d’une minute');
    expect(ago(minutes(42), NOW)).toBe('il y a 42 min');
    expect(ago(minutes(3 * 60 + 5), NOW)).toBe('il y a 3 h');
    expect(ago(minutes(50 * 60), NOW)).toBe('il y a 2 j');
  });
});

describe('versions', () => {
  it('compares numerically, and offers an update only for an older agent', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('1.2.0', '1.2.0')).toBe(0);
    expect(compareVersions('1.2.0', '1.3.0')).toBe(-1);
    expect(updateAvailable('1.2.0', release)).toBe(true);
    expect(updateAvailable('1.3.0', release)).toBe(false);
    expect(updateAvailable('1.4.0', release)).toBe(false);
    expect(updateAvailable(null, release)).toBe(false);
    expect(updateAvailable('1.0.0', { available: false })).toBe(false);
  });
});

describe('deployment wizard', () => {
  it('starts from sensible defaults per mode', () => {
    const manual = defaultDraft('MANUAL', new Date(NOW));
    expect([manual.maxUses, manual.ttlHours, manual.runAs]).toEqual([1, 24, 'NetworkService']);
    expect(manual.label).toMatch(/^Installation manuelle du 17\/12\/2026$/);
    const gpo = defaultDraft('GPO', new Date(NOW));
    expect([gpo.maxUses, gpo.ttlHours]).toEqual([2, 72]);
    expect(draftErrors(gpo)).toEqual({});
  });

  it('refuses what the API would refuse, with a reason per field', () => {
    const base = defaultDraft('INTUNE', new Date(NOW));
    expect(Object.keys(draftErrors({ ...base, label: ' a ' }))).toEqual(['label']);
    expect(Object.keys(draftErrors({ ...base, maxUses: 11 }))).toEqual(['maxUses']);
    expect(Object.keys(draftErrors({ ...base, maxUses: 0 }))).toEqual(['maxUses']);
    expect(Object.keys(draftErrors({ ...base, maxUses: 1.5 }))).toEqual(['maxUses']);
    expect(Object.keys(draftErrors({ ...base, ttlHours: 169 }))).toEqual(['ttlHours']);
    expect(Object.keys(draftErrors({ ...base, runAs: 'gMSA', gmsaAccount: 'CORP\\svc-humely' }))).toEqual(['gmsaAccount']);
    expect(Object.keys(draftErrors({ ...base, runAs: 'gMSA', gmsaAccount: 'svc-humely$' }))).toEqual(['gmsaAccount']);
    expect(draftErrors({ ...base, runAs: 'gMSA', gmsaAccount: ' CORP\\svc-humely$ ' })).toEqual({});
  });

  it('sends exactly the API contract: never a token, never an organisation', () => {
    const body = draftBody({ ...defaultDraft('SCCM', new Date(NOW)), label: '  Déploiement  ', runAs: 'gMSA', gmsaAccount: ' CORP\\svc-humely$ ' });
    expect(body).toEqual({ label: 'Déploiement', maxUses: 2, ttlHours: 72, mode: 'SCCM', runAs: { mode: 'gMSA', account: 'CORP\\svc-humely$' } });
    expect(draftBody(defaultDraft('PDQ', new Date(NOW))).runAs).toEqual({ mode: 'NetworkService' });
  });

  it('has package instructions for every mode, all through install.ps1, none with a token', () => {
    for (const mode of DEPLOYMENT_MODES) {
      const steps = MODE_META[mode].steps({ kind: 'package', folder: PACKAGE_FOLDER });
      expect(steps.length).toBeGreaterThan(1);
      const text = steps.map((s) => `${s.text} ${s.command ?? ''}`).join('\n');
      expect(text).toMatch(/install\.ps1/);
      expect(text).not.toMatch(/hse_|node(\.exe)? |enrollmentToken/i);
    }
  });

  it('has single-file installer instructions for every mode: the downloaded exe, silent outside a double-click, never install.ps1', () => {
    const file = 'HumelySentinelSetup-1.2.0.exe';
    for (const mode of DEPLOYMENT_MODES) {
      const steps = MODE_META[mode].steps({ kind: 'installer', file });
      expect(steps.length).toBeGreaterThan(1);
      const text = steps.map((s) => `${s.text} ${s.command ?? ''}`).join('\n');
      expect(text).toContain(file);
      expect(text).not.toMatch(/install\.ps1|detect\.ps1|hse_|node(\.exe)? |enrollmentToken/i);
      if (mode !== 'MANUAL') expect(text).toContain('/quiet');
      expect(new Set(steps.map((s) => s.text)).size).toBe(steps.length);
    }
    for (const mode of ['INTUNE', 'SCCM', 'PDQ'] as const) {
      const commands = MODE_META[mode].steps({ kind: 'installer', file }).map((s) => s.command ?? '');
      expect(commands).toContain('"C:\\Program Files\\Humely\\Sentinel Agent\\HumelySentinelAgent.exe" uninstall');
    }
  });

  it('offers the installer only when the API says it can build one', () => {
    expect(installerOffer(undefined)).toBeNull();
    expect(installerOffer({ available: false })).toBeNull();
    const base = { available: true as const, version: '1.2.0', publishedAt: '2026-12-18T00:00:00Z', runtime: null, platform: null, minimumOs: null, authenticode: false, signedBy: 'k', files: [], package: { name: 'p.zip', size: 1 } };
    expect(installerOffer(base)).toBeNull();
    expect(installerOffer({ ...base, installer: { available: true, name: 'HumelySentinelSetup-1.2.0.exe', size: 9 } })).toEqual({ available: true, name: 'HumelySentinelSetup-1.2.0.exe', size: 9 });
    expect(installerOffer({ ...base, installer: { available: false, reason: 'SIGNED_EXECUTABLE' } })).toEqual({ available: false, reason: 'SIGNED_EXECUTABLE' });
  });

  it('polls only while a recent key can still enroll a machine', () => {
    const key = (over: Partial<EnrollmentKey>): EnrollmentKey => ({ id: 'k', label: 'k', maxUses: 2, usedCount: 0, expiresAt: minutes(-600), revokedAt: null, lastUsedAt: null, deploymentMode: 'GPO', settings: null, createdAt: minutes(5), state: 'ACTIVE', ...over });
    expect(awaitingEnrollment([key({})], NOW)).toBe(true);
    expect(awaitingEnrollment([key({ usedCount: 2 })], NOW)).toBe(false);
    expect(awaitingEnrollment([key({ state: 'REVOKED' })], NOW)).toBe(false);
    expect(awaitingEnrollment([key({ createdAt: minutes(45) })], NOW)).toBe(false);
    expect(awaitingEnrollment(undefined, NOW)).toBe(false);
  });
});

describe('files', () => {
  it('formats sizes in French', () => {
    expect(formatBytes(512)).toBe('512 o');
    expect(formatBytes(2048)).toBe('2,0 Ko');
    expect(formatBytes(91_320_832)).toBe('87,1 Mo');
  });

  it('hashes with WebCrypto like sha256sum', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc').buffer as ArrayBuffer)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
