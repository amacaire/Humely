import { describe, expect, it } from 'vitest';
import { essentialProgress, isSettled, readiness, setupStatus, smtpStatus, usersStatus } from './quickstart-status';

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
  it('does not count people nobody can reach: a campaign only targets active employees', () => {
    expect(usersStatus(4, 0)).toEqual({ state: 'todo', label: 'Aucun collaborateur actif' });
    expect(usersStatus(4, 3).state).toBe('done');
    expect(setupStatus({ employees: 4, activeEmployees: 0, smtp: { host: 'h', lastTestStatus: 'SUCCESS' } })).toMatchObject({ ready: false, missing: ['users'] });
    // the active count is optional: without it the total decides, as before
    expect(usersStatus(4).state).toBe('done');
  });
  it('reads the whole set-up in three words, from facts only', () => {
    const facts = { employees: 3, activeEmployees: 3, mfaEnabled: false };
    expect(readiness(setupStatus({ ...facts, smtp: null }))).toBe('missing');
    expect(readiness(setupStatus({ ...facts, smtp: { host: 'h', lastTestStatus: 'UNTESTED' } }))).toBe('verify');
    expect(readiness(setupStatus({ ...facts, smtp: { host: 'h', lastTestStatus: 'FAILED' } }))).toBe('verify');
    expect(readiness(setupStatus({ ...facts, smtp: { host: 'h', lastTestStatus: 'SUCCESS' } }))).toBe('ready');
    // two-step login never changes it
    expect(readiness(setupStatus({ ...facts, smtp: { host: 'h', lastTestStatus: 'SUCCESS' }, mfaEnabled: true }))).toBe('ready');
  });
  it('counts only essentials that are really done: a saved but untested server is not', () => {
    expect(essentialProgress(setupStatus({ employees: 3, smtp: { host: 'h', lastTestStatus: 'UNTESTED' } }).steps)).toEqual({ done: 1, total: 2 });
    expect(essentialProgress(setupStatus({ employees: 3, smtp: { host: 'h', lastTestStatus: 'SUCCESS' } }).steps)).toEqual({ done: 2, total: 2 });
    expect(essentialProgress(setupStatus({}).steps)).toEqual({ done: 0, total: 2 });
  });
});
