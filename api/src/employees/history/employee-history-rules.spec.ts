import { auditDetails, diffFields, diffGroups, isEmptyChange } from './employee-history-rules';

describe('diffFields', () => {
  it('keeps only the tracked fields that really change', () => {
    expect(diffFields({ firstName: 'Ana', lastName: 'Lima', department: null }, { firstName: 'Anna', lastName: 'Lima', department: 'Finance' })).toEqual({
      firstName: { from: 'Ana', to: 'Anna' },
      department: { from: null, to: 'Finance' },
    });
  });
  it('treats empty and missing values alike, and ignores fields not given', () => {
    expect(diffFields({ department: '' }, { department: null })).toEqual({});
    expect(diffFields({ email: 'a@b.fr' }, {})).toEqual({});
  });
  it('never records untracked fields', () => {
    expect(diffFields({}, { portalTokenHash: 'x' } as never)).toEqual({});
  });
});

describe('diffGroups', () => {
  it('names the groups gained and lost', () => {
    const names = new Map([['g1', 'Finance'], ['g2', 'Siège'], ['g3', 'RH']]);
    expect(diffGroups(['g1', 'g2'], ['g2', 'g3'], names)).toEqual({ groupsAdded: [{ id: 'g3', name: 'RH' }], groupsRemoved: [{ id: 'g1', name: 'Finance' }] });
  });
});

describe('isEmptyChange', () => {
  it('spots a change that is not worth a line', () => {
    expect(isEmptyChange({ fields: {}, groupsAdded: [], groupsRemoved: [] })).toBe(true);
    expect(isEmptyChange({ reason: 'DIRECTORY_REMOVED' })).toBe(false);
    expect(isEmptyChange({ groupsAdded: [{ id: 'g', name: 'G' }] })).toBe(false);
  });
});

describe('auditDetails', () => {
  it('names the personal fields that changed without ever keeping their values', () => {
    const details = auditDetails({ fields: { firstName: { from: 'Ana', to: 'Anna' }, email: { from: 'ana@acme.fr', to: 'anna@acme.fr' }, department: { from: 'RH', to: 'Finance' } } });
    expect(details).toEqual({ fields: ['firstName', 'email', 'department'] });
    expect(JSON.stringify(details)).not.toMatch(/Ana|acme|Finance|RH/);
  });
  it('keeps the status before/after, the groups by name and the reason', () => {
    expect(auditDetails({ fields: { status: { from: 'ACTIVE', to: 'INACTIVE' } }, groupsAdded: [{ id: 'g', name: 'Siège' }], groupsRemoved: [{ id: 'h', name: 'Paris' }], reason: 'GROUP_DELETED' })).toEqual({
      fields: ['status'], status: { from: 'ACTIVE', to: 'INACTIVE' }, groupsAdded: ['Siège'], groupsRemoved: ['Paris'], reason: 'GROUP_DELETED',
    });
  });
});
