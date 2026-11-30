// What the sign-in form checks before it asks the server: only what cannot possibly work (nothing typed, not an address), so each problem is shown next to its
// field. The server stays the authority on whether the account and the password are right — and says so in one sentence, without telling which of the two was wrong.

import { tr } from './i18n';

export type LoginFields = { email: string; password: string };
export type LoginErrors = Partial<Record<keyof LoginFields, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin({ email, password }: LoginFields): LoginErrors {
  const errors: LoginErrors = {};
  if (!email.trim()) errors.email = tr('Indiquez votre adresse e-mail.');
  else if (!EMAIL.test(email.trim())) errors.email = tr('Cette adresse e-mail n’est pas valide.');
  if (!password) errors.password = tr('Saisissez votre mot de passe.');
  return errors;
}

/** An error shown while the person leaves a field: only for something typed that cannot work — an empty field waits for the submit, nobody is told off for not having started. */
export function validateLoginOnLeave(field: keyof LoginFields, fields: LoginFields): string | undefined {
  if (field === 'password' || fields[field].trim() === '') return undefined;
  return validateLogin(fields)[field];
}
