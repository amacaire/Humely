import { describe, expect, it } from 'vitest';
import { connectionHealth, CONTROL_META, evidenceLines, POSTURE_META, rateLabel, runProgressLabel, type ControlStatus, type Posture } from './sentinel';

describe('rateLabel', () => {
  it('never shows a missing rate as zero', () => {
    expect(rateLabel(null)).toBe('Non calculable');
    expect(rateLabel(0)).toBe('0 %');
    expect(rateLabel(66.7)).toBe('66,7 %');
  });
});

describe('connectionHealth', () => {
  const base = { syncStatus: 'IDLE', lastRunStatus: 'SUCCEEDED', lastSuccessAt: '2026-01-01T00:00:00Z' };
  it('says what happened, failures first', () => {
    expect(connectionHealth(base).label).toBe('À jour');
    expect(connectionHealth({ ...base, lastRunStatus: 'FAILED' }).label).toBe('Dernière collecte échouée');
    expect(connectionHealth({ ...base, lastRunStatus: 'PARTIAL' }).label).toBe('Collecte partielle');
    expect(connectionHealth({ ...base, stale: true }).label).toBe('Données obsolètes');
    expect(connectionHealth({ ...base, lastSuccessAt: null, lastRunStatus: null }).label).toBe('Jamais collecté');
    expect(connectionHealth({ ...base, syncStatus: 'RUNNING' }).label).toBe('Collecte en cours');
  });
  it('a failed run with older good data is still reported as failed, not up to date', () => {
    expect(connectionHealth({ ...base, lastRunStatus: 'FAILED', stale: false }).tone).toBe('rose');
  });
});

describe('wording', () => {
  it('no status promises safety', () => {
    const texts = [...Object.values(POSTURE_META).flatMap((m) => [m.title, m.text]), ...Object.values(CONTROL_META).flatMap((m) => [m.label, m.help])].join(' ');
    expect(texts).not.toMatch(/sécurisé|conforme|protégé|aucun risque[.,]/i);
    expect(POSTURE_META.NO_MAJOR_RISK_DETECTED.text).toMatch(/ne garantit pas/);
    expect(CONTROL_META.PASS.help).toMatch(/ne prouve pas/);
  });
  it('covers every status the API can send', () => {
    const postures: Posture[] = ['NOT_CONNECTED', 'NO_DATA', 'ACTION_REQUIRED', 'ATTENTION_NEEDED', 'INCOMPLETE', 'NO_MAJOR_RISK_DETECTED'];
    for (const p of postures) expect(POSTURE_META[p]).toBeDefined();
    const statuses: ControlStatus[] = ['RISK', 'PASS', 'NOT_VERIFIABLE', 'INSUFFICIENT_DATA', 'NOT_RUN', 'STALE', 'COLLECTION_ERROR'];
    for (const s of statuses) expect(CONTROL_META[s]).toBeDefined();
  });
});

describe('evidenceLines', () => {
  it('labels known keys and keeps unknown ones visible', () => {
    const lines = evidenceLines({ roles: ['Global Administrator'], isMfaRegistered: false, somethingNew: 'x', lastActivityAt: null });
    expect(lines).toEqual([{ label: 'Rôles', value: 'Global Administrator' }, { label: 'MFA enregistrée', value: 'Non' }, { label: 'somethingNew', value: 'x' }, { label: 'Dernière connexion connue', value: 'Non renseigné' }]);
  });
  it('explains an approximate date and a nesting path', () => {
    expect(evidenceLines({ precision: 'APPROXIMATE' })[0].value).toMatch(/Approximative/);
    expect(evidenceLines({ groups: [{ group: 'Domain Admins', via: ['A', 'B'] }] })[0].value).toBe('Domain Admins (via A → B)');
  });
});

describe('runProgressLabel (FUN-18)', () => {
  it('says what a run in progress is doing, and nothing for a finished one', () => {
    expect(runProgressLabel({ status: 'RUNNING', stage: 'RECEIVED', trigger: 'AGENT' })).toBe('Envoi de l’agent reçu, en attente de traitement');
    expect(runProgressLabel({ status: 'RUNNING', stage: null, trigger: 'AGENT' })).toBe('Envoi de l’agent en cours');
    expect(runProgressLabel({ status: 'QUEUED', stage: null, trigger: 'MANUAL' })).toBe('En file d’attente');
    expect(runProgressLabel({ status: 'RUNNING', stage: 'SOMETHING_NEW', trigger: 'AUTO' })).toBe('Étape SOMETHING_NEW');
    expect(runProgressLabel({ status: 'SUCCEEDED', stage: null, trigger: 'AGENT' })).toBeNull();
  });
});
