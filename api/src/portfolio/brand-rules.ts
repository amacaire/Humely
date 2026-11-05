// Pure (Jest-testable): the white label of a cabinet — the display name its clients' e-mails leave under.

export const MAX_SENDER_NAME = 120;

/**
 * A display name for the From header: one short line of plain text. Angle brackets, quotes, semicolons and every control character (a line break in a
 * header is how a header gets injected) are dropped. Nothing left → null (the cabinet's own name is used).
 */
export function cleanSenderName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const text = input.replace(/[\u0000-\u001f\u007f<>"\\;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_SENDER_NAME).trim();
  return text || null;
}

/** What a cabinet shows on its clients' pages and e-mails, in words for the screen that lets the cabinet choose. */
export const BRAND_SURFACES = [
  'les pages de vos collaborateurs (Mon espace, formations, Cyber League, page après clic) : le nom et le logo du cabinet',
  'les e-mails envoyés au nom du client (invitations, rappels, résumés) : le nom d’expéditeur du cabinet, avec l’adresse d’envoi du client',
  'les PDF (rapports, certificats) : le nom et le logo du cabinet',
] as const;
export const BRAND_NEVER = 'Jamais sur les simulations de phishing : elles gardent l’expéditeur de leur scénario.';

/**
 * The display name a transactional e-mail leaves under. Priority: an explicit override (course e-mail customisation) > the cabinet's brand (when the client wears
 * it) > the identity configured for sending (the client's own SMTP name, or "Humely"). Only the NAME ever changes: the address stays the one the client's mail
 * server accepts, so a cabinet's brand can never make a message look like it comes from an address that is not the client's.
 */
export function displayNameFor(input: { override?: string | null; brand?: string | null; configured: string }): string {
  return input.override?.trim() || input.brand?.trim() || input.configured;
}
