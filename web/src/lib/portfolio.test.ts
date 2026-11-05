import { describe, expect, it } from 'vitest';
import { roleLabelOf, switchFailure } from './portfolio';

describe('roleLabelOf', () => {
  it('shows the custom role the member holds, else the fixed role — nothing else', () => {
    expect(roleLabelOf({ role: 'ANALYST', customRoleName: 'Support RH' })).toBe('Support RH');
    expect(roleLabelOf({ role: 'ANALYST', customRoleName: null })).toBe('Analyste');
    expect(roleLabelOf({ role: 'ADMIN' })).toBe('Administrateur');
    expect(roleLabelOf({ role: 'OWNER' })).toBe('Propriétaire');
  });
});

describe('switchFailure', () => {
  it('a lost membership says so, and asks for the list to be refreshed', () => {
    expect(switchFailure({ status: 404 }, 'Acme')).toEqual({ message: expect.stringContaining('plus accès à « Acme »'), accessLost: true });
    expect(switchFailure({ status: 403 }, 'Acme').accessLost).toBe(true);
  });
  it('any other failure says the previous organisation is still the active one', () => {
    const failure = switchFailure(new Error('network'), 'Acme');
    expect(failure.accessLost).toBe(false);
    expect(failure.message).toContain('toujours dans l’organisation précédente');
  });
});
