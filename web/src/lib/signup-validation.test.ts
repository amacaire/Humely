import { describe, expect, it } from 'vitest';
import { SIGNUP_FIELD_ORDER, validateSignup, validateSignupOnLeave } from './signup-validation';

const valid = { name: 'Jeanne Martin', email: 'jeanne@acme.fr', password: 'motdepasse', organizationName: 'Acme' };

describe('sign-up validation', () => {
  it('accepts what the API accepts', () => {
    expect(validateSignup(valid)).toEqual({});
  });
  it('names every missing field, each on its own', () => {
    expect(Object.keys(validateSignup({ name: ' ', email: '', password: '', organizationName: '  ' })).sort()).toEqual(['email', 'name', 'organizationName', 'password']);
  });
  it('mirrors the API constraints: 8-character password, valid address, name up to 200 characters', () => {
    expect(validateSignup({ ...valid, password: '1234567' }).password).toMatch(/8 caractères/);
    expect(validateSignup({ ...valid, password: '12345678' }).password).toBeUndefined();
    expect(validateSignup({ ...valid, email: 'jeanne@acme' }).email).toBeDefined();
    expect(validateSignup({ ...valid, name: 'a'.repeat(201) }).name).toBeDefined();
  });
  it('lists the fields in the order of the form', () => {
    expect(SIGNUP_FIELD_ORDER).toEqual(['name', 'email', 'password', 'organizationName']);
  });
});

describe('validateSignupOnLeave', () => {
  const fields = { name: '', email: 'marie@', password: 'abc', organizationName: '' };
  it('flags only what is typed and cannot work', () => {
    expect(validateSignupOnLeave('email', fields)).toBe('Cette adresse e-mail n’est pas valide.');
    expect(validateSignupOnLeave('password', fields)).toBe('Le mot de passe doit contenir au moins 8 caractères.');
    expect(validateSignupOnLeave('name', fields)).toBeUndefined();
    expect(validateSignupOnLeave('organizationName', fields)).toBeUndefined();
  });
  it('says nothing about a good value', () => {
    expect(validateSignupOnLeave('password', { ...fields, password: 'abcdefgh' })).toBeUndefined();
  });
});
