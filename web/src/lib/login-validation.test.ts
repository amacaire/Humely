import { describe, expect, it } from 'vitest';
import { validateLogin, validateLoginOnLeave } from './login-validation';

describe('validateLogin', () => {
  it('asks for what is missing, in the order of the form', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({ email: 'Indiquez votre adresse e-mail.', password: 'Saisissez votre mot de passe.' });
  });
  it('refuses what is not an address, and accepts an address with spaces around it', () => {
    expect(validateLogin({ email: 'marie@', password: 'x' }).email).toBe('Cette adresse e-mail n’est pas valide.');
    expect(validateLogin({ email: ' marie@acme.fr ', password: 'x' })).toEqual({});
  });
  it('does not judge the password: only the server knows', () => {
    expect(validateLogin({ email: 'a@b.fr', password: 'a' })).toEqual({});
  });
});

describe('validateLoginOnLeave', () => {
  it('speaks up on leaving only for something typed that cannot work', () => {
    expect(validateLoginOnLeave('email', { email: 'marie@', password: '' })).toBe('Cette adresse e-mail n’est pas valide.');
    expect(validateLoginOnLeave('email', { email: '', password: '' })).toBeUndefined();
    expect(validateLoginOnLeave('password', { email: 'a@b.fr', password: '' })).toBeUndefined();
  });
});
