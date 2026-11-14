// Defence in depth for what leaves the platform towards the external AI model: a tool result is sent to the provider as part of the conversation.
// The tools already return aggregates only (explicit field projection), so this guard is a second lock, not the first: if a future change makes a tool return a
// person's name, e-mail or identifier, it never reaches the model. Pure module (no framework import) so it is unit-tested.

/** Keys that describe a person (or a list of people). Matched case-insensitively, whatever the nesting. */
const PERSONAL_KEYS = new Set([
  'email', 'emails', 'firstname', 'lastname', 'fullname', 'displayname', 'employee', 'employees', 'employeeid', 'employeeids', 'attentionemployees',
  'individuals', 'recipient', 'recipients', 'phone', 'phonenumber', 'username', 'upn', 'userprincipalname', 'reviewhref',
]);

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
export const MASKED_ADDRESS = '[adresse masquée]';
const MAX_DEPTH = 12;

/** Returns a copy of `value` with every personal key removed and every e-mail address inside a string masked. Never mutates its input. */
export function redactForModel(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return null;
  if (typeof value === 'string') return value.replace(EMAIL_PATTERN, MASKED_ADDRESS);
  if (Array.isArray(value)) return value.map((item) => redactForModel(item, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (PERSONAL_KEYS.has(key.toLowerCase())) continue;
      out[key] = redactForModel(inner, depth + 1);
    }
    return out;
  }
  return value;
}
