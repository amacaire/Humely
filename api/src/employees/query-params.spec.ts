import { MAX_IDS_IN_QUERY, QueryParamError, parseGroupFilter, parseIdList, positiveInt } from './query-params';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('Employees query parameters (audit 2026-12-10)', () => {
  it('a group filter is a group id, « none » or nothing; anything else is a 400, never a query', () => {
    expect(parseGroupFilter(undefined)).toBeUndefined();
    expect(parseGroupFilter('')).toBeUndefined();
    expect(parseGroupFilter('none')).toBe('none');
    expect(parseGroupFilter(A)).toBe(A);
    for (const bad of ['abc', `${A}'`, "' or 1=1 --", 'NONE ']) expect(() => parseGroupFilter(bad)).toThrow(QueryParamError);
  });

  it('a list of ids keeps ids only, without duplicates, and refuses a malformed one instead of dropping it', () => {
    expect(parseIdList(undefined)).toBeUndefined();
    expect(parseIdList(`${A},${B},${A}`)).toEqual([A, B]);
    expect(parseIdList(` ${A} ,,${B}`)).toEqual([A, B]);
    expect(() => parseIdList(`${A},abc`)).toThrow(QueryParamError);
  });

  it('a list of ids is bounded', () => {
    const many = Array.from({ length: MAX_IDS_IN_QUERY + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`).join(',');
    expect(() => parseIdList(many)).toThrow(QueryParamError);
  });

  it('a page or a size is a positive integer, otherwise the fallback', () => {
    expect(positiveInt(undefined, 1)).toBe(1);
    expect(positiveInt('abc', 1)).toBe(1);
    expect(positiveInt('-5', 25)).toBe(25);
    expect(positiveInt('0', 25)).toBe(25);
    expect(positiveInt('2.5', 25)).toBe(25);
    expect(positiveInt('3', 1)).toBe(3);
    expect(positiveInt('500', 25, 200)).toBe(200);
  });
});
