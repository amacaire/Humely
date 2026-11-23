import { describe, expect, it } from 'vitest';
import { initials, linksCsv, parsePastedEmails } from './assign';

describe('parsePastedEmails', () => {
  it('finds e-mails in lines, commas, semicolons and "Name <address>" forms, lower-cased and de-duplicated', () => {
    const text = 'Alice Martin <Alice@Corp.fr>; bob@corp.fr,\nchloe@corp.fr\r\nALICE@corp.fr\n"Dan" (dan@corp.fr).';
    expect(parsePastedEmails(text)).toEqual(['alice@corp.fr', 'bob@corp.fr', 'chloe@corp.fr', 'dan@corp.fr']);
  });
  it('ignores words that are not addresses and returns nothing for plain text', () => {
    expect(parsePastedEmails('bonjour à tous, voici la liste')).toEqual([]);
    expect(parsePastedEmails('a@b')).toEqual([]);
  });
  it('caps a huge paste', () => {
    const text = Array.from({ length: 500 }, (_, i) => `u${i}@corp.fr`).join('\n');
    expect(parsePastedEmails(text, 50)).toHaveLength(50);
  });
});

describe('initials', () => {
  it('uses the first and last words', () => {
    expect(initials('Alice Martin')).toBe('AM');
    expect(initials('Jean-Pierre de La Tour')).toBe('JT');
    expect(initials('Cher')).toBe('C');
    expect(initials('  ')).toBe('?');
  });
});

describe('linksCsv', () => {
  it('writes a header and one line per person, neutralising formulas and quoting separators', () => {
    const csv = linksCsv([{ name: '=SUM(A1)', email: 'a@b.fr', url: 'https://x/cours/1' }, { name: 'Dupont; Jean', email: 'j@b.fr', url: 'https://x/cours/2' }]);
    expect(csv.startsWith('﻿Nom;E-mail;Lien')).toBe(true);
    expect(csv).toContain("'=SUM(A1);a@b.fr;https://x/cours/1");
    expect(csv).toContain('"Dupont; Jean";j@b.fr');
  });
});

import { dueDatePresets, inviteTally, localDateInput, longDate } from './assign';
describe('due date helpers', () => {
  it('writes a date the way a date input holds it, in the local calendar', () => {
    expect(localDateInput(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDateInput(new Date(2026, 11, 31))).toBe('2026-12-31');
  });
  it('offers a week, two weeks and a month ahead, crossing month and year ends', () => {
    const p = dueDatePresets(new Date(2026, 11, 20));
    expect(p.map((x) => x.value)).toEqual(['2026-12-27', '2027-01-03', '2027-01-19']);
    expect(p.map((x) => x.label)).toEqual(['Dans 7 jours', 'Dans 14 jours', 'Dans 30 jours']);
  });
  it('never offers a day before today', () => {
    const now = new Date(2026, 5, 15);
    for (const preset of dueDatePresets(now)) expect(preset.value > localDateInput(now)).toBe(true);
  });
  it('writes a long French date', () => {
    expect(longDate('2026-12-12')).toBe('12 décembre 2026');
  });
});
describe('inviteTally', () => {
  it('counts each outcome apart', () => {
    expect(inviteTally(['SENT', 'SENT', 'PENDING', 'FAILED', 'NOT_SENT'])).toEqual({ sent: 2, pending: 1, failed: 1, notSent: 1 });
    expect(inviteTally([])).toEqual({ sent: 0, pending: 0, failed: 0, notSent: 0 });
  });
});
