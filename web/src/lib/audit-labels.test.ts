import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { actionsMatching, auditActionLabel, auditChangeLines, isSensitiveAction } from './audit-labels';

describe('audit log labels', () => {
  it('translates known actions and keeps a readable fallback', () => {
    expect(auditActionLabel('SETTINGS_CHANGED')).toBe('Informations de l’organisation modifiées');
    expect(auditActionLabel('ORGANIZATION_EXPORTED')).toBe('Export complet des données');
    expect(auditActionLabel('SOMETHING_NEW_ADDED')).toBe('Something new added');
  });

  it('says what changed, from → to', () => {
    expect(auditChangeLines('SETTINGS_CHANGED', { changes: { timezone: { from: 'Europe/Paris', to: 'America/Toronto' }, dpoContact: { from: '', to: 'dpo@acme.fr' } } }))
      .toEqual(['Fuseau horaire : Europe/Paris → America/Toronto', 'Contact RGPD : (vide) → dpo@acme.fr']);
    expect(auditChangeLines('MFA_POLICY_CHANGED', { from: false, to: true })).toEqual(['MFA obligatoire : désactivée → activée']);
    expect(auditChangeLines('USER_UPDATED', { role: 'ADMIN' })).toEqual([]);
    expect(auditChangeLines('SETTINGS_CHANGED', null)).toEqual([]);
  });
  it('reads a personal profile change: name parts and the photo (never the image itself)', () => {
    expect(auditActionLabel('PROFILE_UPDATED')).toBe('Profil personnel modifié (nom ou photo)');
    expect(auditChangeLines('PROFILE_UPDATED', { changes: { firstName: { from: 'Marie', to: 'Marie Claire' }, lastName: { from: 'Dupont', to: null } } })).toEqual(['Prénom : Marie → Marie Claire', 'Nom : Dupont → (vide)']);
    expect(auditChangeLines('PROFILE_UPDATED', { changes: { avatar: { from: null, to: 'nouvelle photo' } } })).toEqual(['Photo de profil : (vide) → nouvelle photo']);
    expect(auditChangeLines('USER_EMAIL_CHANGED', { changes: { email: { from: 'a@example.com', to: 'b@example.com' } } })).toEqual(['Adresse e-mail : a@example.com → b@example.com']);
  });
});

describe('every recorded action has a label', () => {
  // The log shows what the API records: an action written in api/src without a label would appear as a code turned into a sentence, in English.
  const apiSources = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' || name === 'dist' ? [] : apiSources(path);
    return /\.ts$/.test(name) && !/\.spec\.ts$/.test(name) ? [path] : [];
  });
  const recorded = new Set(apiSources(join(__dirname, '../../../api/src')).flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/action: '([A-Z][A-Z0-9_]+)'/g)].map((m) => m[1])));
  it('finds the recorded actions', () => {
    expect(recorded.size).toBeGreaterThan(100);
  });
  it('labels every one of them', () => {
    const unlabelled = [...recorded].filter((code) => auditActionLabel(code) === auditActionLabel('UNKNOWN_CODE_FOR_TEST') || /^[A-Z][a-z]+( [a-z_]+)*$/.test(auditActionLabel(code)) && auditActionLabel(code).toLowerCase().replace(/ /g, '_') === code.toLowerCase());
    expect(unlabelled).toEqual([]);
  });
  it('marks sensitive entries and matches a text to action labels', () => {
    expect(isSensitiveAction('MFA_POLICY_CHANGED')).toBe(true);
    expect(isSensitiveAction('RISK_CALCULATION_COMPLETED')).toBe(false);
    expect(actionsMatching('export', ['ORGANIZATION_EXPORTED', 'GROUP_CREATED', 'AUDIT_LOG_EXPORTED'])).toEqual(['ORGANIZATION_EXPORTED', 'AUDIT_LOG_EXPORTED']);
    expect(actionsMatching('é', ['GROUP_CREATED'])).toEqual([]);
    expect(actionsMatching('SUPPRIMEE', ['ORGANIZATION_DELETED'])).toEqual(['ORGANIZATION_DELETED']);
  });
});
