// What POST /auth/signup refuses (SignupDto), checked before sending so each problem is shown next to its field. The API stays
// the authority: anything it rejects anyway is shown as returned.

import { tr } from './i18n';

export type SignupFields = { name: string; email: string; password: string; organizationName: string };
export type SignupErrors = Partial<Record<keyof SignupFields, string>>;

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignup(fields: SignupFields): SignupErrors {
  const errors: SignupErrors = {};
  if (!fields.name.trim()) errors.name = tr('Indiquez votre nom.');
  else if (fields.name.trim().length > 200) errors.name = tr('Votre nom ne peut pas dépasser 200 caractères.');
  if (!fields.email.trim()) errors.email = tr('Indiquez votre adresse e-mail professionnelle.');
  else if (!EMAIL.test(fields.email.trim())) errors.email = tr('Cette adresse e-mail n’est pas valide.');
  if (!fields.password) errors.password = tr('Choisissez un mot de passe.');
  else if (fields.password.length < MIN_PASSWORD_LENGTH) errors.password = tr('Le mot de passe doit contenir au moins {min} caractères.', { min: MIN_PASSWORD_LENGTH });
  if (!fields.organizationName.trim()) errors.organizationName = tr('Indiquez le nom de votre entreprise.');
  return errors;
}

/** The order the fields appear in, so focus goes to the first one to fix. */
export const SIGNUP_FIELD_ORDER: (keyof SignupFields)[] = ['name', 'email', 'password', 'organizationName'];

/** What to say when the person leaves a field: only for something typed that cannot work (a bad address, a password too short). An empty field waits for the submit — nobody is told off for not having started. */
export function validateSignupOnLeave(field: keyof SignupFields, fields: SignupFields): string | undefined {
  if (fields[field].trim() === '') return undefined;
  return validateSignup(fields)[field];
}
