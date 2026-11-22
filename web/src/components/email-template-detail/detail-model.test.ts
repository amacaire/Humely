import { describe, expect, it } from 'vitest';
import { createLeafBlock, createColumnsBlock, emptyDocument } from '../../lib/template-blocks';
import { changedFields, contentSummary, fieldProblems, sinceWords, statusWords, usageWords, type Fields } from './detail-model';

const stored: Fields = { name: 'Facture', subject: 'Facture en attente', category: 'Finance', language: 'fr', isActive: true, contentType: 'HTML', body: '<p>x</p>' };

describe('changedFields', () => {
  it('is empty when nothing differs', () => expect(changedFields({ ...stored }, stored)).toEqual([]));
  it('names exactly what was edited', () => expect(changedFields({ ...stored, subject: 'Autre', isActive: false }, stored).sort()).toEqual(['isActive', 'subject']));
});

describe('fieldProblems', () => {
  it('asks for a name and a subject, in plain words', () => {
    const p = fieldProblems({ ...stored, name: '  ', subject: '' }, { code: false });
    expect(p.name).toContain('nom');
    expect(p.subject).toContain('objet');
    expect(p.body).toBeUndefined();
  });
  it('asks for content only on a code template', () => {
    expect(fieldProblems({ ...stored, body: ' ' }, { code: true }).body).toBeTruthy();
    expect(fieldProblems({ ...stored, body: ' ' }, { code: false }).body).toBeUndefined();
    expect(fieldProblems(stored, { code: true })).toEqual({});
  });
});

describe('sinceWords', () => {
  const now = new Date('2026-11-22T12:00:00Z').getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();
  it('says it in words while recent', () => {
    expect(sinceWords(ago(10_000), now)).toBe('à l’instant');
    expect(sinceWords(ago(60_000), now)).toBe('il y a 1 minute');
    expect(sinceWords(ago(5 * 60_000), now)).toBe('il y a 5 minutes');
    expect(sinceWords(ago(3 * 3_600_000), now)).toBe('il y a 3 heures');
    expect(sinceWords(ago(30 * 3_600_000), now)).toBe('hier');
    expect(sinceWords(ago(4 * 86_400_000), now)).toBe('il y a 4 jours');
  });
  it('gives the date once it is old, and never goes negative on a clock skew', () => {
    expect(sinceWords(ago(30 * 86_400_000), now)).toMatch(/^le \d+ octobre 2026$/);
    expect(sinceWords(new Date(now + 5000).toISOString(), now)).toBe('à l’instant');
  });
});

describe('contentSummary', () => {
  it('counts blocks, columns included, and lists the variables used', () => {
    const columns = createColumnsBlock(2);
    columns.props.columns[0].push(createLeafBlock('TEXT', '#000') as never);
    const text = createLeafBlock('TEXT', '#000'); if (text.type === 'TEXT') text.props.text = 'Bonjour {{first_name}}';
    const button = createLeafBlock('BUTTON', '#000');
    const s = contentSummary({ ...emptyDocument(), blocks: [text, columns, button] }, '');
    expect(s.blocks).toBe(4);
    expect(s.variables).toEqual(expect.arrayContaining(['first_name', 'link']));
  });
  it('has no block count for a code template, only its variables', () => {
    const s = contentSummary(null, '<a href="{{link}}">{{company_name}}</a>');
    expect(s.blocks).toBeNull();
    expect(s.variables.sort()).toEqual(['company_name', 'link']);
  });
});

describe('words', () => {
  it('explains the status and the usage', () => {
    expect(statusWords(true).label).toBe('Actif');
    expect(statusWords(false).meaning).toContain('Masqué');
    expect(usageWords(0)).toContain('Pas encore');
    expect(usageWords(1)).toBe('Utilisé dans 1 campagne');
    expect(usageWords(3)).toBe('Utilisé dans 3 campagnes');
  });
});
