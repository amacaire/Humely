import { describe, expect, it } from 'vitest';
import { simulationStatus } from './simulations-status';

const date = (iso: string) => iso.slice(0, 10);

describe('smtp', () => {
  it('says nothing when it cannot be read', () => expect(simulationStatus('smtp', {}, date)).toBeNull());
  it('is not configured, to test, failed, or ready — from the real test result', () => {
    expect(simulationStatus('smtp', { smtp: null }, date)).toMatchObject({ text: 'Non configuré', tone: 'attention' });
    expect(simulationStatus('smtp', { smtp: { lastTestStatus: 'UNTESTED', lastTestedAt: null } }, date)).toMatchObject({ text: 'À tester', tone: 'attention' });
    expect(simulationStatus('smtp', { smtp: { lastTestStatus: 'FAILED', lastTestedAt: '2026-11-01T10:00:00Z' } }, date)).toMatchObject({ tone: 'error' });
    expect(simulationStatus('smtp', { smtp: { lastTestStatus: 'SUCCESS', lastTestedAt: '2026-11-01T10:00:00Z' } }, date)).toMatchObject({ text: 'Prêt · testé le 2026-11-01', tone: 'ok' });
  });
});

describe('domain', () => {
  it('is ok only once verified — never because it was declared', () => {
    expect(simulationStatus('domain', { domain: null }, date)).toMatchObject({ text: 'Non déclaré', tone: 'attention' });
    expect(simulationStatus('domain', { domain: { status: 'PENDING' } }, date)).toMatchObject({ text: 'En attente de vérification', tone: 'attention' });
    expect(simulationStatus('domain', { domain: { status: 'FAILED' } }, date)).toMatchObject({ tone: 'error' });
    expect(simulationStatus('domain', { domain: { status: 'VERIFIED' } }, date)).toMatchObject({ text: 'Vérifié', tone: 'ok' });
  });
});

describe('report button', () => {
  it('shows the latest real report, or says none arrived — it never claims an installation', () => {
    expect(simulationStatus('report', { reports: ['2026-09-15T21:22:00Z', '2026-10-02T08:00:00Z'] }, date)).toMatchObject({ text: 'Dernier signalement le 2026-10-02' });
    expect(simulationStatus('report', { reports: [] }, date)).toMatchObject({ text: 'Aucun signalement reçu', tone: 'neutral' });
    expect(simulationStatus('report', {}, date)).toBeNull();
  });
});

describe('after a simulation', () => {
  it('is personalised only when a setting is really set', () => {
    expect(simulationStatus('learning', { learning: {} }, date)).toMatchObject({ text: 'Message générique' });
    expect(simulationStatus('learning', { learning: { primaryColor: '#123456' } }, date)).toMatchObject({ text: 'Personnalisé', tone: 'ok' });
    expect(simulationStatus('learning', {}, date)).toBeNull();
  });
});
