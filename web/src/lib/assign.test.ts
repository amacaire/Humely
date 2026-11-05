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
