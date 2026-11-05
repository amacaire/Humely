// Mirrors api/src/common/template-languages.ts — kept as a plain array, not tied to a DB enum, so
// adding a language is a one-line change on both sides, no migration.
export const TEMPLATE_LANGUAGES: { code: string; label: string; flag: string }[] = [
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'pt', label: 'Português', flag: '🇵🇹' },
  { code: 'nl', label: 'Nederlands', flag: '🇳🇱' },
];

const BY_CODE = new Map(TEMPLATE_LANGUAGES.map((l) => [l.code, l]));

export function languageLabel(code: string): string {
  return BY_CODE.get(code)?.label ?? code.toUpperCase();
}

export function languageFlag(code: string): string {
  return BY_CODE.get(code)?.flag ?? '🌐';
}
