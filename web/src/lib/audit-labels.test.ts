import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditChangeLines } from './audit-labels';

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
