import { sanitizeEmailList } from './email-list';

describe('sanitizeEmailList', () => {
  it('returns an empty list for non-array input', () => {
    expect(sanitizeEmailList(undefined)).toEqual([]);
    expect(sanitizeEmailList(null)).toEqual([]);
    expect(sanitizeEmailList('not-an-array')).toEqual([]);
  });

  it('trims and lowercases valid addresses', () => {
    expect(sanitizeEmailList([' A@Example.com '])).toEqual(['a@example.com']);
  });

  it('drops invalid entries but keeps the valid ones', () => {
    expect(sanitizeEmailList(['ok@example.com', 'not-an-email', '', 42, null, 'also-ok@example.com']))
      .toEqual(['ok@example.com', 'also-ok@example.com']);
  });

  it('deduplicates case-insensitively', () => {
    expect(sanitizeEmailList(['a@example.com', 'A@EXAMPLE.COM'])).toEqual(['a@example.com']);
  });

  it('caps at the given max (default 20)', () => {
    const many = Array.from({ length: 30 }, (_, i) => `user${i}@example.com`);
    expect(sanitizeEmailList(many)).toHaveLength(20);
    expect(sanitizeEmailList(many, 3)).toHaveLength(3);
  });
});
