// Pure, dependency-free validator for the public /contact form — same discipline as
// marketing-events/marketing-event.ts: a closed set of accepted shapes, so a hostile or malformed
// submission can never reach the database or the notification email as free-form input.

// 'support': a signed-in customer asking for help from the help centre (POST /help-center/support), identity from the session.
export const CONTACT_TOPICS = ['partenaire', 'tarification', 'devis', 'produit', 'autre', 'support'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

const MAX_NAME_LENGTH = 200;
const MAX_EMAIL_LENGTH = 320;
const MAX_ORGANIZATION_LENGTH = 255;
const MAX_MESSAGE_LENGTH = 4000;
const MIN_MESSAGE_LENGTH = 10;
// A generous but real cap on the simplest possible email shape — the sanity check a form field needs, not a full
// RFC 5322 validator (that's what the real signal is: did an actual mailbox-shaped string get typed in).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class ContactMessageError extends Error {}

export type ValidatedContactMessage = {
  name: string;
  email: string;
  organizationName: string | null;
  topic: ContactTopic;
  message: string;
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Throws ContactMessageError on anything outside the accepted shape — the controller converts this to a 400.
 * Returns `null` (not an error) specifically for a honeypot trigger: the caller responds with the same fake
 * success a real visitor gets, so a bot never learns which field gave it away, and nothing is stored. Never
 * partially accepts a submission either way. */
export function validateContactMessage(input: unknown): ValidatedContactMessage | null {
  if (!isPlainObject(input)) throw new ContactMessageError('Formulaire invalide.');
  // Checked first, before any other validation: a bot's garbage in every other field shouldn't produce a
  // confusing 400 when the real tell (the honeypot) already identifies it.
  if (typeof input.website === 'string' && input.website.trim().length > 0) return null;

  const name = input.name;
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > MAX_NAME_LENGTH) throw new ContactMessageError('Nom invalide.');

  const email = input.email;
  if (typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email.trim())) throw new ContactMessageError('Adresse e-mail invalide.');

  const rawOrganization = input.organizationName;
  const organizationName = rawOrganization === undefined || rawOrganization === null || rawOrganization === '' ? null : rawOrganization;
  if (organizationName !== null && (typeof organizationName !== 'string' || organizationName.length > MAX_ORGANIZATION_LENGTH)) throw new ContactMessageError('Nom d’entreprise invalide.');

  if (typeof input.topic !== 'string' || !(CONTACT_TOPICS as readonly string[]).includes(input.topic)) throw new ContactMessageError('Sujet invalide.');

  const message = input.message;
  if (typeof message !== 'string' || message.trim().length < MIN_MESSAGE_LENGTH || message.length > MAX_MESSAGE_LENGTH) throw new ContactMessageError('Message invalide : au moins 10 caractères, 4000 maximum.');

  return { name: name.trim(), email: email.trim(), organizationName: organizationName?.trim() || null, topic: input.topic as ContactTopic, message: message.trim() };
}
