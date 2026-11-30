import { describe, expect, it } from 'vitest';
import { changedEmailParts, effectiveSender, emailErrors, insertAtCaret, isValidEmail, senderKeptUnderDefaultTheme, testFailureKind, unknownTokens } from './course-email';
import type { CourseEmailSettings } from './training-settings';

const base: CourseEmailSettings = { useDefaultTheme: false, senderName: null, senderEmail: null, invitationSubject: null, invitationViaSimulationSubject: null, reminderSubject: null, invitationBody: null, reminderBody: null };

describe('unknownTokens', () => {
  it('accepts the three variables, with spaces and any case, exactly as the server does', () => {
    expect(unknownTokens('Bonjour {{first_name}}, {{ Company_Name }} · {{course_name}}')).toEqual([]);
  });
  it('lists the markers the server would leave as written, once each', () => {
    expect(unknownTokens('{{prenom}} {{first_name}} {{prenom}} {{ last_name }}')).toEqual(['{{prenom}}', '{{ last_name }}']);
  });
});

describe('insertAtCaret', () => {
  it('inserts at the caret and moves it after the variable', () => {
    expect(insertAtCaret('Bonjour ,', 8, 8, '{{first_name}}', 100)).toEqual({ value: 'Bonjour {{first_name}},', caret: 22 });
  });
  it('replaces a selection', () => {
    expect(insertAtCaret('Bonjour XX', 8, 10, '{{first_name}}', 100)?.value).toBe('Bonjour {{first_name}}');
  });
  it('refuses to go past the limit, and clamps a wild caret', () => {
    expect(insertAtCaret('abc', 3, 3, '{{first_name}}', 10)).toBeNull();
    expect(insertAtCaret('abc', 99, 120, 'X', 10)?.value).toBe('abcX');
  });
});

describe('emailErrors', () => {
  it('accepts an empty draft and a good address', () => {
    expect(emailErrors(base)).toEqual({});
    expect(emailErrors({ ...base, senderEmail: ' formation@acme.fr ' })).toEqual({});
  });
  it('flags a bad address and the texts over the limits the API enforces', () => {
    const errors = emailErrors({ ...base, senderEmail: 'formation@', senderName: 'x'.repeat(101), invitationSubject: 'x'.repeat(151), reminderBody: 'x'.repeat(4001) });
    expect(Object.keys(errors).sort()).toEqual(['invitationSubject', 'reminderBody', 'senderEmail', 'senderName']);
  });
  it('isValidEmail matches the server rule', () => {
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('a b@c.fr')).toBe(false);
  });
});

describe('effectiveSender', () => {
  const server = { fromName: 'Acme Sécurité', fromEmail: 'securite@acme.fr' };
  it('uses the saved sender before the server identity, field by field', () => {
    expect(effectiveSender({ ...base, senderName: 'Formation Acme' }, server)).toEqual({ name: 'Formation Acme', email: 'securite@acme.fr', nameFrom: 'custom', emailFrom: 'server' });
  });
  it('says when nothing is known', () => {
    expect(effectiveSender(base, null)).toEqual({ name: null, email: null, nameFrom: 'unknown', emailFrom: 'unknown' });
  });
  it('a saved sender stays in force under the default theme', () => {
    expect(senderKeptUnderDefaultTheme({ ...base, useDefaultTheme: true, senderName: 'X' })).toBe(true);
    expect(senderKeptUnderDefaultTheme({ ...base, useDefaultTheme: true })).toBe(false);
    expect(senderKeptUnderDefaultTheme({ ...base, senderName: 'X' })).toBe(false);
  });
});

describe('changedEmailParts / testFailureKind', () => {
  it('names what changed', () => {
    expect(changedEmailParts(base, { ...base, reminderBody: 'x', senderName: 'y' })).toEqual(['Expéditeur', 'Rappel']);
    expect(changedEmailParts(base, base)).toEqual([]);
  });
  it('reads the API sentences', () => {
    expect(testFailureKind('Adresse e-mail de test invalide.')).toBe('invalid-address');
    expect(testFailureKind('Aucun serveur d’envoi configuré : configurez…')).toBe('no-server');
    expect(testFailureKind('boom')).toBe('other');
  });
});
