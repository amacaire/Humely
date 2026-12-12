import { directoryErasureKey, emailErasureKey, isErasedPerson } from './erasure-keys';

const ORG_A = '11111111-1111-4111-8111-111111111111';
const ORG_B = '22222222-2222-4222-8222-222222222222';

describe('erasure keys (decision of 2026-12-11)', () => {
  it('are one-way fingerprints that hold neither the address nor the id', () => {
    const key = emailErasureKey(ORG_A, 'marie.dupont@acme.fr');
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain('marie');
    expect(directoryErasureKey(ORG_A, 'MICROSOFT_ENTRA', 'abc-123')).not.toContain('abc');
  });

  it('do not match across organisations', () => {
    expect(emailErasureKey(ORG_A, 'a@x.fr')).not.toBe(emailErasureKey(ORG_B, 'a@x.fr'));
    expect(directoryErasureKey(ORG_A, 'GOOGLE_WORKSPACE', 'u1')).not.toBe(directoryErasureKey(ORG_B, 'GOOGLE_WORKSPACE', 'u1'));
  });

  it('ignore the case and the spaces of an address, and tell the directories apart', () => {
    expect(emailErasureKey(ORG_A, ' Marie@ACME.fr ')).toBe(emailErasureKey(ORG_A, 'marie@acme.fr'));
    expect(directoryErasureKey(ORG_A, 'GOOGLE_WORKSPACE', 'u1')).not.toBe(directoryErasureKey(ORG_A, 'MICROSOFT_ENTRA', 'u1'));
  });

  it('recognise an erased person by either fingerprint', () => {
    const erased = { directory: new Set([directoryErasureKey(ORG_A, 'MICROSOFT_ENTRA', 'id-1')]), email: new Set([emailErasureKey(ORG_A, 'old@x.fr')]) };
    expect(isErasedPerson(ORG_A, 'MICROSOFT_ENTRA', { externalId: 'id-1', email: 'new@x.fr' }, erased)).toBe(true);
    expect(isErasedPerson(ORG_A, 'MICROSOFT_ENTRA', { externalId: 'id-9', email: 'OLD@x.fr' }, erased)).toBe(true);
    expect(isErasedPerson(ORG_A, 'MICROSOFT_ENTRA', { externalId: 'id-9', email: 'other@x.fr' }, erased)).toBe(false);
    expect(isErasedPerson(ORG_B, 'MICROSOFT_ENTRA', { externalId: 'id-1', email: 'old@x.fr' }, erased)).toBe(false);
  });
});
