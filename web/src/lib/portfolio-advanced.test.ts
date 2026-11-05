import { describe, expect, it } from 'vitest';
import { curlExample, formatMoney, groupByBatch, keyState, ruleSentence, statementCsv, thresholdProblem, tierSentence, viewsLabel, type ActivityItem, type Statement } from './portfolio-advanced';

describe('API keys', () => {
  it('words a key\'s state; a revoked or expired key is never usable', () => {
    expect(keyState({ revokedAt: '2026-11-01T00:00:00Z', expiresAt: null, usable: false })).toBe('Révoquée');
    expect(keyState({ revokedAt: null, expiresAt: '2026-10-01T00:00:00Z', usable: false })).toBe('Expirée');
    expect(keyState({ revokedAt: null, expiresAt: null, usable: true })).toBe('Active');
    expect(keyState({ revokedAt: null, expiresAt: '2027-01-15T12:00:00Z', usable: true })).toMatch(/^Valable jusqu’au 1[45]\/01\/2027$/);
  });
  it('gives a copyable example that never contains a real key', () => {
    const c = curlExample('/api/v1/partner', 'https://api.example.com');
    expect(c).toContain('https://api.example.com/api/v1/partner/organizations');
    expect(c).toContain('hk_live_VOTRE_CLE');
    expect(c).toContain('Idempotency-Key');
  });
});

const statement: Statement = {
  currency: 'EUR', billableClients: 2, tier: { minClients: 2, discountPercent: 10 }, next: { tier: { minClients: 5, discountPercent: 15 }, missing: 3 },
  lines: [
    { id: '1', name: 'Alpha', plan: 'essentiel', employees: 50, billable: true, listCents: 10_000, discountCents: 1_000, netCents: 9_000 },
    { id: '2', name: '=HYPERLINK("http://evil")', plan: 'pro', employees: 10, billable: true, listCents: 7_900, discountCents: 790, netCents: 7_110 },
    { id: '3', name: 'Essai; avec point-virgule', plan: null, employees: 3, billable: false, listCents: 0, discountCents: 0, netCents: 0 },
  ],
  listCents: 17_900, discountCents: 1_790, netCents: 16_110,
};
describe('the consolidated statement', () => {
  it('formats money in the French way', () => expect(formatMoney(12_345)).toMatch(/^123,45\s€$/));
  it('exports a spreadsheet that says it is an estimate, with a BOM and semicolons', () => {
    const csv = statementCsv(statement, 'Offre test');
    const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe('Estimation mensuelle, pas une facture — offre « Offre test »');
    expect(lines[1]).toBe('Client;Offre;Collaborateurs;Facturable;Prix public (mensuel);Remise;Net (mensuel)');
    expect(lines[2]).toBe('Alpha;essentiel;50;oui;100,00;10,00;90,00');
    expect(lines[lines.length - 1]).toBe('Total;;;2;179,00;17,90;161,10');
  });
  it('neutralises a client named like a formula and quotes a name with a separator', () => {
    const lines = statementCsv(statement, null).split('\r\n');
    expect(lines.some((l) => l.startsWith(`"'=HYPERLINK(""http://evil"")"`))).toBe(true);
    expect(lines.some((l) => l.startsWith('"Essai; avec point-virgule";'))).toBe(true);
    expect(lines[0]).toContain('aucune offre partenaire définie : prix publics');
  });
  it('words the tier reached and what is missing for the next', () => {
    expect(tierSentence(statement.tier, statement.next)).toBe('Palier atteint : 10 % de remise à partir de 2 clients. Encore 3 clients payants pour passer à 15 %.');
    expect(tierSentence(null, null)).toBe('Aucun palier atteint pour l’instant.');
    expect(tierSentence({ minClients: 2, discountPercent: 10 }, { tier: { minClients: 3, discountPercent: 12 }, missing: 1 })).toContain('Encore 1 client payant pour passer à 12 %');
  });
});

describe('alert rules', () => {
  it('words a rule with its threshold and tag', () => {
    expect(ruleSentence({ label: 'Score de risque au-dessus de…', threshold: 70, unit: 'sur 100', tag: null })).toBe('Score de risque au-dessus de 70 sur 100');
    expect(ruleSentence({ label: 'Risque en hausse de… points en 30 jours', threshold: 5, unit: 'points', tag: null })).toBe('Risque en hausse de 5 points en 30 jours');
    expect(ruleSentence({ label: 'Paiement en retard', threshold: null, unit: null, tag: 'Santé' })).toBe('Paiement en retard · clients « Santé »');
  });
  it('checks a threshold per kind', () => {
    expect(thresholdProblem('RISK_ABOVE', 70)).toBeNull();
    expect(thresholdProblem('RISK_ABOVE', 0)).not.toBeNull();
    expect(thresholdProblem('RISK_ABOVE', 101)).not.toBeNull();
    expect(thresholdProblem('RISK_ABOVE', 5.5)).not.toBeNull();
    expect(thresholdProblem('RISK_ABOVE', null)).not.toBeNull();
    expect(thresholdProblem('PAYMENT_LATE', null)).toBeNull();
  });
});

const item = (id: string, batchId: string | null): ActivityItem => ({ id, action: 'X', createdAt: '2026-11-05T10:00:00Z', clientId: 'c', clientName: 'C', resourceType: null, batchId, detail: {} });
describe('the journal', () => {
  it('folds consecutive lines of the same batch, leaves the others alone', () => {
    const groups = groupByBatch([item('1', 'b1'), item('2', 'b1'), item('3', null), item('4', 'b1'), item('5', 'b2')]);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([['1', '2'], ['3'], ['4'], ['5']]);
    expect(groupByBatch([])).toEqual([]);
  });
  it('gives each group a distinct key', () => { const g = groupByBatch([item('1', 'b1'), item('3', null), item('4', 'b1')]); expect(new Set(g.map((x) => x.key)).size).toBe(3); });
});

describe('shares', () => {
  it('words the views', () => { expect(viewsLabel(0)).toBe('Jamais consulté'); expect(viewsLabel(1)).toBe('Consulté 1 fois'); expect(viewsLabel(4)).toBe('Consulté 4 fois'); });
});
