import { EN } from './messages/en';

export type Language = 'fr' | 'en';
export type Vars = Record<string, string | number>;

export const LANGUAGES: ReadonlyArray<{ value: Language; label: string }> = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
];
export const isLanguage = (value: unknown): value is Language => value === 'fr' || value === 'en';
export const localeOf = (language: Language): string => (language === 'en' ? 'en-GB' : 'fr-FR');

/** Index of the brace that closes the one opened at `open`, or -1. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/** `one {# item} other {# items}` → [selector, text] pairs. */
function pluralOptions(spec: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  let i = 0;
  while (i < spec.length) {
    while (i < spec.length && /\s/.test(spec[i])) i++;
    const start = i;
    while (i < spec.length && !/[\s{]/.test(spec[i])) i++;
    const selector = spec.slice(start, i);
    while (i < spec.length && /\s/.test(spec[i])) i++;
    if (!selector || spec[i] !== '{') break;
    const end = closing(spec, i);
    if (end < 0) break;
    out.push([selector, spec.slice(i + 1, end)]);
    i = end + 1;
  }
  return out;
}

/**
 * Fills `{name}` and `{count, plural, one {# item} other {# items}}` (`=0 {…}` allowed). A missing variable leaves the placeholder visible, which
 * is louder than a silent blank. Apostrophes are plain characters (French is full of them): there is no escaping.
 */
export function format(template: string, vars: Vars | undefined, language: Language): string {
  if (!template.includes('{')) return template;
  let out = '';
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{', i);
    if (open < 0) { out += template.slice(i); break; }
    out += template.slice(i, open);
    const end = closing(template, open);
    if (end < 0) { out += template.slice(open); break; }
    const inner = template.slice(open + 1, end);
    const parts = inner.match(/^\s*([\w.]+)\s*,\s*plural\s*,([\s\S]*)$/);
    if (parts) {
      const raw = vars?.[parts[1]];
      const n = typeof raw === 'number' ? raw : Number(raw);
      const options = pluralOptions(parts[2]);
      const exact = options.find(([s]) => s === `=${n}`);
      const category = new Intl.PluralRules(localeOf(language)).select(n);
      const chosen = exact ?? options.find(([s]) => s === category) ?? options.find(([s]) => s === 'other');
      out += chosen ? format(chosen[1].replace(/#/g, n.toLocaleString(localeOf(language))), vars, language) : '';
    } else if (/^[\w.]+$/.test(inner.trim()) && vars && inner.trim() in vars) {
      out += String(vars[inner.trim()]);
    } else {
      out += template.slice(open, end + 1);
    }
    i = end + 1;
  }
  return out;
}

/** The variable names a template uses, read with the same grammar as `format` (a one-word plural branch such as `one {done}` is text, not a variable). */
export function placeholdersOf(template: string): string[] {
  const names = new Set<string>();
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{', i);
    if (open < 0) break;
    const end = closing(template, open);
    if (end < 0) break;
    const inner = template.slice(open + 1, end);
    const parts = inner.match(/^\s*([\w.]+)\s*,\s*plural\s*,([\s\S]*)$/);
    if (parts) {
      names.add(parts[1]);
      for (const [, text] of pluralOptions(parts[2])) placeholdersOf(text).forEach((n) => names.add(n));
    } else if (/^[\w.]+$/.test(inner.trim())) names.add(inner.trim());
    i = end + 1;
  }
  return [...names];
}

const warned = new Set<string>();

/** The French text IS the key. English comes from the dictionary; a text with no entry stays French (and says so once in development). */
export function translate(language: Language, key: string, vars?: Vars): string {
  let message = key;
  if (language === 'en') {
    const entry = EN[key];
    if (entry !== undefined) message = entry;
    else if (process.env.NODE_ENV === 'development' && !warned.has(key)) {
      warned.add(key);
      console.warn(`[i18n] no English text for: ${key}`);
    }
  }
  return format(message, vars, language);
}

/** Marks a French text defined away from where it is displayed (a constant, a menu table): identity at runtime, found by the coverage test. Display it with `t(value)`. */
export const tx = <T extends string>(text: T): T => text;
