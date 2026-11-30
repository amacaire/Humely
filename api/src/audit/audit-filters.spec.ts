import { isFiltered, parseActionCodes, parseAuditFilters } from './audit-filters';

describe('parseActionCodes', () => {
  it('keeps well-formed codes, once each, and drops the rest', () => {
    expect(parseActionCodes('MFA_POLICY_CHANGED, ORGANIZATION_EXPORTED,MFA_POLICY_CHANGED')).toEqual(['MFA_POLICY_CHANGED', 'ORGANIZATION_EXPORTED']);
    expect(parseActionCodes("x'; drop table audit_logs;--,lower_case,AB-CD,A")).toEqual(['A']);
    expect(parseActionCodes('')).toEqual([]);
    expect(parseActionCodes(undefined)).toEqual([]);
  });
  it('is bounded', () => {
    const many = Array.from({ length: 200 }, (_, i) => `CODE_${i}`).join(',');
    expect(parseActionCodes(many)).toHaveLength(60);
  });
});

describe('parseAuditFilters', () => {
  it('is the whole log when nothing is asked', () => {
    const f = parseAuditFilters({});
    expect(f).toEqual({ actor: undefined, actions: [], text: undefined, from: undefined, to: undefined, automatic: true });
    expect(isFiltered(f)).toBe(false);
  });
  it('turns the actor and the free text into literal "contains" patterns', () => {
    const f = parseAuditFilters({ actor: 'alice_100%', q: 'export' });
    expect(f.actor).toBe('%alice\\_100\\%%');
    expect(f.text).toEqual({ pattern: '%export%', actions: [] });
  });
  it('carries the codes the interface matched to the free text', () => {
    expect(parseAuditFilters({ q: 'export', qActions: 'ORGANIZATION_EXPORTED,EMPLOYEES_EXPORTED_CSV' }).text?.actions).toEqual(['ORGANIZATION_EXPORTED', 'EMPLOYEES_EXPORTED_CSV']);
  });
  it('ignores a blank search and an unusable date, rather than refusing', () => {
    const f = parseAuditFilters({ q: '   ', from: 'not a date', to: '1850-01-01' });
    expect(f.text).toBeUndefined();
    expect(f.from).toBeUndefined();
    expect(f.to).toBeUndefined();
  });
  it('puts a reversed period right', () => {
    const f = parseAuditFilters({ from: '2026-11-20T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' });
    expect(f.from!.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(f.to!.toISOString()).toBe('2026-11-20T00:00:00.000Z');
  });
  it('leaves out automatic events only when asked to', () => {
    expect(parseAuditFilters({ automatic: 'false' }).automatic).toBe(false);
    expect(parseAuditFilters({ automatic: '0' }).automatic).toBe(false);
    expect(parseAuditFilters({ automatic: 'true' }).automatic).toBe(true);
    expect(isFiltered(parseAuditFilters({ automatic: 'false' }))).toBe(true);
  });
  it('bounds the actor text', () => {
    expect(parseAuditFilters({ actor: 'a'.repeat(500) }).actor).toBe(`%${'a'.repeat(100)}%`.replace(/^%a{100}%$/, `%${'a'.repeat(100)}%`));
  });
});

describe('the same filters for the list and the export', () => {
  it('reads an identifier typed in the search as a literal pattern (an underscore or a percent sign is not a wildcard)', () => {
    expect(parseAuditFilters({ q: '63ef_2d00%' }).text?.pattern).toBe('%63ef\\_2d00\\%%');
  });
  it('says an export is filtered as soon as any filter narrows it, and not otherwise', () => {
    expect(isFiltered(parseAuditFilters({}))).toBe(false);
    expect(isFiltered(parseAuditFilters({ q: 'marie' }))).toBe(true);
    expect(isFiltered(parseAuditFilters({ from: '2026-11-01T00:00:00Z' }))).toBe(true);
    expect(isFiltered(parseAuditFilters({ automatic: 'false' }))).toBe(true);
  });
});

