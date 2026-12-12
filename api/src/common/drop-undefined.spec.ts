import { dropUndefined } from './drop-undefined';

class PrivacyDto {
  minGroupSize?: number;
  observationDays?: number;
  resultsRetentionMonths?: number | null;
}
class Inner { a?: string; b?: string; }
class Outer { inner?: Inner; list?: Inner[]; }

describe('dropUndefined', () => {
  it('reproduces the defect: a declared DTO field is an own property set to undefined, which a spread lets overwrite the stored value', () => {
    const dto = Object.assign(new PrivacyDto(), { minGroupSize: 6 });
    expect(Object.keys(dto)).toEqual(['minGroupSize', 'observationDays', 'resultsRetentionMonths']);
    expect({ minGroupSize: 8, observationDays: 14, resultsRetentionMonths: 24, ...dto }.resultsRetentionMonths).toBeUndefined();
  });

  it('keeps the stored values that were not sent once the undefined keys are gone', () => {
    const dto = dropUndefined(Object.assign(new PrivacyDto(), { minGroupSize: 6 }));
    expect({ minGroupSize: 8, observationDays: 14, resultsRetentionMonths: 24, ...dto }).toEqual({ minGroupSize: 6, observationDays: 14, resultsRetentionMonths: 24 });
    expect(dto).toBeInstanceOf(PrivacyDto);
  });

  it('keeps null, which the client chose (e.g. « keep until erased »)', () => {
    const dto = dropUndefined(Object.assign(new PrivacyDto(), { resultsRetentionMonths: null }));
    expect(dto).toEqual({ resultsRetentionMonths: null });
    expect('resultsRetentionMonths' in dto).toBe(true);
  });

  it('goes through nested DTOs and arrays of them, without changing array lengths', () => {
    const outer = Object.assign(new Outer(), { inner: Object.assign(new Inner(), { a: 'x' }), list: [Object.assign(new Inner(), { b: 'y' }), undefined] });
    dropUndefined(outer);
    expect(Object.keys(outer)).toEqual(['inner', 'list']);
    expect(Object.keys(outer.inner!)).toEqual(['a']);
    expect(Object.keys(outer.list![0]!)).toEqual(['b']);
    expect(outer.list).toHaveLength(2);
  });

  it('leaves primitives, dates and buffers as they are', () => {
    const date = new Date(0);
    expect(dropUndefined(date)).toBe(date);
    expect(dropUndefined('x')).toBe('x');
    expect(dropUndefined(null)).toBeNull();
    expect(dropUndefined(Buffer.from('ab')).length).toBe(2);
  });
});
