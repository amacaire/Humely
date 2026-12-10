import { describe, expect, it } from 'vitest';
import { HttpError } from './api';
import { classifyProblem, confirmState, firstInvalid, groupKey, lengthHint, lengthState, MIN_PASSWORD_LENGTH, RECOMMENDED_PASSWORD_LENGTH, SessionEnded, strengthWarning, validatePasswordForm } from './account-security';

describe('the password rules are the server\'s, no stricter', () => {
  it('keeps the minimum the server enforces (ChangePasswordDto: 8 characters) and only advises more', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
    expect(RECOMMENDED_PASSWORD_LENGTH).toBe(12);
  });

  it('accepts exactly what the server accepts: 8 characters, whatever they are', () => {
    expect(validatePasswordForm({ current: 'a', next: 'aaaaaaaa', confirm: 'aaaaaaaa' })).toEqual({});
    expect(validatePasswordForm({ current: 'a', next: '12345678', confirm: '12345678' })).toEqual({});
    expect(validatePasswordForm({ current: 'a', next: 'password', confirm: 'password' })).toEqual({});
  });

  it('does not require a different password from the current one, because the server does not', () => {
    expect(validatePasswordForm({ current: 'sameSAME1', next: 'sameSAME1', confirm: 'sameSAME1' })).toEqual({});
  });

  it('refuses what the server would refuse, before asking it', () => {
    expect(validatePasswordForm({ current: '', next: 'aaaaaaaa', confirm: 'aaaaaaaa' }).current).toBeTruthy();
    expect(validatePasswordForm({ current: 'a', next: 'aaaaaaa', confirm: 'aaaaaaa' }).next).toBeTruthy();
    expect(validatePasswordForm({ current: 'a', next: '', confirm: '' })).toMatchObject({ next: expect.any(String), confirm: expect.any(String) });
  });

  it('asks for the confirmation to be identical (a check the server cannot make: it never receives it)', () => {
    expect(validatePasswordForm({ current: 'a', next: 'aaaaaaaa', confirm: 'aaaaaaab' }).confirm).toBeTruthy();
  });

  it('points at the first field to fix, in the order of the form', () => {
    expect(firstInvalid({ confirm: 'x', next: 'y' })).toBe('next');
    expect(firstInvalid({ current: 'x', confirm: 'y' })).toBe('current');
    expect(firstInvalid({})).toBeNull();
  });
});

describe('length guidance', () => {
  it('moves from nothing, to short of the minimum, to accepted, to the recommended length', () => {
    expect([0, 3, 7, 8, 11, 12, 40].map(lengthState)).toEqual(['empty', 'short', 'short', 'valid', 'valid', 'recommended', 'recommended']);
  });
  it('says how far a short password is from the minimum, and never calls the minimum a recommendation', () => {
    expect(lengthHint(0)).toContain('8');
    expect(lengthHint(5)).toContain('{n}');
    expect(lengthHint(7)).toMatch(/1 caractère/);
    expect(lengthHint(9)).toMatch(/Accepté/);
    expect(lengthHint(14)).toMatch(/recommandée/);
  });
});

describe('confirmState', () => {
  it('says nothing while the person is still typing a shorter confirmation', () => {
    expect(confirmState('abcdefgh', '', false)).toBe('idle');
    expect(confirmState('abcdefgh', 'abc', false)).toBe('idle');
  });
  it('reports a match as soon as it is one, and a mismatch once the field was left or is as long as the first', () => {
    expect(confirmState('abcdefgh', 'abcdefgh', false)).toBe('match');
    expect(confirmState('abcdefgh', 'abc', true)).toBe('mismatch');
    expect(confirmState('abcdefgh', 'abcdefgx', false)).toBe('mismatch');
  });
});

describe('strengthWarning', () => {
  it('names the most telling weakness, and nothing when there is none', () => {
    expect(strengthWarning(['COMMON_WORD', 'COMMON_PASSWORD'])).toMatch(/plus utilisés/);
    expect(strengthWarning(['SEQUENCE'])).toMatch(/123/);
    expect(strengthWarning(['LONG_ENOUGH'])).toBeNull();
    expect(strengthWarning([])).toBeNull();
  });
});

describe('what the server answered', () => {
  const http = (status: number, message: string) => new HttpError(message, status);

  it('tells a wrong current password from a wrong code, by the server\'s own sentence', () => {
    expect(classifyProblem(http(401, 'Mot de passe actuel invalide.'), 'password').kind).toBe('wrong-password');
    expect(classifyProblem(http(401, 'Mot de passe invalide.'), 'mfa-disable').kind).toBe('wrong-password');
    expect(classifyProblem(http(401, 'Code invalide.'), 'mfa-confirm').kind).toBe('wrong-code');
    expect(classifyProblem(http(401, 'Code invalide.'), 'mfa-disable').kind).toBe('wrong-code');
  });

  it('never echoes technical wording for a setup that is no longer in progress', () => {
    const problem = classifyProblem(http(409, "Aucune configuration MFA en attente — appelez d'abord /auth/mfa/setup."), 'mfa-confirm');
    expect(problem.kind).toBe('expired-setup');
    expect(problem.text).not.toContain('/auth');
  });

  it('shows the server\'s own refusal when an organization requires the second factor (it names which)', () => {
    const refusal = 'La double authentification est exigée par « Acme » : elle ne peut pas être désactivée.';
    expect(classifyProblem(http(409, refusal), 'mfa-disable')).toEqual({ kind: 'blocked', text: refusal });
  });

  it('says what to do after too many attempts, after a server failure and after a lost connection', () => {
    expect(classifyProblem(http(429, 'ThrottlerException: Too Many Requests'), 'password')).toMatchObject({ kind: 'rate-limited' });
    expect(classifyProblem(http(500, 'Internal'), 'password')).toMatchObject({ kind: 'other' });
    expect(classifyProblem(new TypeError('Failed to fetch'), 'password')).toMatchObject({ kind: 'network' });
  });

  it('reports an ended session as such', () => {
    expect(classifyProblem(new SessionEnded(), 'password').kind).toBe('expired');
  });

  it('exposes nothing technical in any of these messages', () => {
    for (const status of [401, 409, 429, 500]) {
      const { text } = classifyProblem(http(status, status === 409 ? 'x' : 'Mot de passe invalide.'), 'password');
      expect(text).not.toMatch(/stack|sql|exception|undefined/i);
    }
  });
});

describe('groupKey', () => {
  it('reads a setup key in groups of four', () => {
    expect(groupKey('JBSWY3DPEHPK3PXP')).toBe('JBSW Y3DP EHPK 3PXP');
    expect(groupKey('jbsw y3dp')).toBe('jbsw y3dp');
  });
});
