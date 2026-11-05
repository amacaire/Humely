import { describe, expect, it } from 'vitest';
import { objectiveLabel } from './library-meta';

describe('objectiveLabel', () => {
  it('turns a known objective key into its sentence', () => {
    expect(objectiveLabel('IDENTIFY_SUSPICIOUS_LINK')).toBe('Identifier un lien suspect');
    expect(objectiveLabel('VERIFY_PAYMENT_REQUEST')).toBe('Vérifier une demande de paiement');
  });
  it('passes free text written by the author through', () => {
    expect(objectiveLabel('Repérer un faux portail de connexion')).toBe('Repérer un faux portail de connexion');
  });
  it('never shows an unknown identifier, and hides an empty value', () => {
    expect(objectiveLabel('SOME_FUTURE_KEY')).toBeNull();
    expect(objectiveLabel('  ')).toBeNull();
    expect(objectiveLabel(null)).toBeNull();
  });
});
