import { describe, expect, it } from 'vitest';
import { HttpError } from './api';
import { formatDuration, friendlyError, libraryQuery, looksLikeImageUrl, metaLine, relativeDate } from './training';

describe('training display helpers', () => {
  it('formats duration and skips unknown values', () => {
    expect(formatDuration(10)).toBe('10 min');
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(0)).toBeNull();
    expect(metaLine({ durationMinutes: 10, difficulty: 'BEGINNER' })).toBe('10 min · Débutant');
    expect(metaLine({ durationMinutes: null, difficulty: 'ADVANCED' })).toBe('Avancé');
    expect(metaLine({ durationMinutes: null, difficulty: null })).toBe('');
  });
  it('says how long ago something changed, coarsely', () => {
    const now = new Date('2026-09-23T12:00:00Z');
    expect(relativeDate('2026-09-23T11:59:40Z', now)).toBe('à l’instant');
    expect(relativeDate('2026-09-23T09:00:00Z', now)).toBe('il y a 3 heures');
    expect(relativeDate('2026-09-20T12:00:00Z', now)).toBe('il y a 3 jours');
    expect(relativeDate('2026-09-21T12:00:00Z', now)).toBe('avant-hier');
    expect(relativeDate('2026-09-22T12:00:00Z', now)).toBe('hier');
    expect(relativeDate('2026-08-23T12:00:00Z', now)).toBe('le mois dernier');
  });
});

describe('friendlyError', () => {
  it('maps the status to a French sentence and never echoes the backend message', () => {
    const leak = 'select * from training_modules where organization_id = ... violates constraint';
    for (const status of [400, 401, 403, 404, 409, 429, 500]) {
      const message = friendlyError(new HttpError(leak, status), 'update');
      expect(message).not.toContain('select');
      expect(message).not.toContain('constraint');
      expect(message.length).toBeGreaterThan(10);
    }
    expect(friendlyError(new HttpError('x', 403))).toContain('droits');
    expect(friendlyError(new HttpError('x', 404))).toContain('introuvable');
  });
  it('falls back to a network message for anything else', () => {
    expect(friendlyError(new TypeError('Failed to fetch'), 'create')).toBe('Impossible de créer la formation. Vérifiez votre connexion et réessayez.');
    expect(friendlyError(new TypeError('x'))).toContain('charger');
  });
});

describe('libraryQuery', () => {
  const none = { search: '', category: '', status: '' as const };
  it('sends only what is set, and the status filter only for the organization section', () => {
    expect(libraryQuery('PLATFORM', 1, 9, none)).toBe('scope=PLATFORM&page=1&limit=9');
    expect(libraryQuery('PLATFORM', 2, 9, { search: ' phishing ', category: 'Phishing', status: 'DRAFT' })).toBe('scope=PLATFORM&page=2&limit=9&search=phishing&category=Phishing');
    expect(libraryQuery('ORGANIZATION', 1, 9, { search: '', category: '', status: 'DRAFT' })).toBe('scope=ORGANIZATION&page=1&limit=9&status=DRAFT');
  });
  it('encodes what the person typed', () => {
    expect(libraryQuery('PLATFORM', 1, 9, { search: 'a&b=c', category: '', status: '' })).toContain('search=a%26b%3Dc');
  });
});

describe('looksLikeImageUrl', () => {
  it('accepts well-formed http(s) URLs only', () => {
    expect(looksLikeImageUrl('https://example.com/cover.png')).toBe(true);
    expect(looksLikeImageUrl('http://example.com/cover.png')).toBe(true);
    expect(looksLikeImageUrl('javascript:alert(1)')).toBe(false);
    expect(looksLikeImageUrl('  ')).toBe(false);
    expect(looksLikeImageUrl('not a url')).toBe(false);
  });

  it('sends a title sort only when one is chosen (the default order stays out of the URL)', () => {
    expect(libraryQuery('ORGANIZATION', 1, 20, { search: '', category: '', status: '' })).not.toContain('sort');
    expect(libraryQuery('ORGANIZATION', 1, 20, { search: '', category: '', status: '', sort: 'recent' })).not.toContain('sort');
    expect(libraryQuery('ORGANIZATION', 1, 20, { search: '', category: '', status: '', sort: 'name_asc' })).toContain('sort=name_asc');
    expect(libraryQuery('PLATFORM', 2, 9, { search: '', category: '', status: '', sort: 'name_desc' })).toContain('sort=name_desc');
  });
});
