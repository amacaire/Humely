import { describe, expect, it } from 'vitest';
import { isSettled, setupStatus, smtpStatus, usersStatus } from './quickstart-status';

describe('quick start status', () => {
  it('is ready only once there are people and a saved sending server', () => {
    expect(setupStatus({ employees: 0, smtp: null, mfaEnabled: false })).toMatchObject({ ready: false, missing: ['users', 'smtp'] });
    expect(setupStatus({ employees: 3, smtp: null, mfaEnabled: false })).toMatchObject({ ready: false, missing: ['smtp'] });
    expect(setupStatus({ employees: 3, smtp: { host: 'smtp.acme.fr', lastTestStatus: 'SUCCESS' }, mfaEnabled: false })).toMatchObject({ ready: true, missing: [] });
  });
  it('never calls the account security step essential', () => {
    expect(setupStatus({ employees: 1, smtp: { host: 'h', lastTestStatus: 'SUCCESS' }, mfaEnabled: false }).ready).toBe(true);
  });
  it('never claims ready while the facts are still loading or hidden from this role', () => {
    expect(setupStatus({}).ready).toBe(false);
    expect(usersStatus(undefined).state).toBe('unknown');
  });
  it('says what the last SMTP test said: verified, failed, or not tested yet', () => {
    expect(smtpStatus({ host: 'h', lastTestStatus: 'SUCCESS' })).toEqual({ state: 'done', label: 'Connexion vérifiée' });
    expect(smtpStatus({ host: 'h', lastTestStatus: 'FAILED' }).state).toBe('warning');
    expect(smtpStatus({ host: 'h', lastTestStatus: 'UNTESTED' }).label).toBe('Enregistré, non testé');
    expect(smtpStatus(null).state).toBe('todo');
  });
  it('counts people in French', () => {
    expect(usersStatus(1).label).toBe('1 collaborateur');
    expect(usersStatus(1200).label).toMatch(/^1\s200 collaborateurs$/);
  });
  it('offers to continue (rather than skip) once something usable is in place', () => {
    expect(isSettled(smtpStatus({ host: 'h', lastTestStatus: 'UNTESTED' }))).toBe(true);
    expect(isSettled(usersStatus(0))).toBe(false);
  });
});
