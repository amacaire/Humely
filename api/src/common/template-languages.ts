/** Supported template languages — a plain array, not a DB enum, so adding one is a one-line change
 * with no migration. Kept short and European-first, matching this product's default market
 * (organizations.country defaults to 'FR'); easy to extend later without touching the schema. */
export const TEMPLATE_LANGUAGES = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl'] as const;

export type TemplateLanguage = (typeof TEMPLATE_LANGUAGES)[number];

export function isValidTemplateLanguage(value: string): value is TemplateLanguage {
  return (TEMPLATE_LANGUAGES as readonly string[]).includes(value);
}
