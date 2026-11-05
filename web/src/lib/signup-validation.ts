// What POST /auth/signup refuses (SignupDto), checked before sending so each problem is shown next to its field. The API stays
// the authority: anything it rejects anyway is shown as returned.

export type SignupFields = { name: string; email: string; password: string; organizationName: string };
export type SignupErrors = Partial<Record<keyof SignupFields, string>>;

export const MIN_PASSWORD_LENGTH = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignup(fields: SignupFields): SignupErrors {
  const errors: SignupErrors = {};
  if (!fields.name.trim()) errors.name = 'Indiquez votre nom.';
  else if (fields.name.trim().length > 200) errors.name = 'Votre nom ne peut pas dépasser 200 caractères.';
  if (!fields.email.trim()) errors.email = 'Indiquez votre adresse e-mail professionnelle.';
  else if (!EMAIL.test(fields.email.trim())) errors.email = 'Cette adresse e-mail n’est pas valide.';
  if (!fields.password) errors.password = 'Choisissez un mot de passe.';
  else if (fields.password.length < MIN_PASSWORD_LENGTH) errors.password = `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`;
  if (!fields.organizationName.trim()) errors.organizationName = 'Indiquez le nom de votre entreprise.';
  return errors;
}

/** The order the fields appear in, so focus goes to the first one to fix. */
export const SIGNUP_FIELD_ORDER: (keyof SignupFields)[] = ['name', 'email', 'password', 'organizationName'];
