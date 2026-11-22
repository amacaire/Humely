import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { isLanguage, localeOf, translate, type Language, type Vars } from './translate';

const STORAGE_KEY = 'humely_lang_pref';
const listeners = new Set<() => void>();
let current: Language = 'fr';
let initialised = false;

function init() {
  if (initialised || typeof window === 'undefined') return;
  initialised = true;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) current = stored;
  } catch {
    // Storage blocked: the account's saved preference still applies once /me/preferences answers.
  }
}

export function getLanguage(): Language {
  init();
  return current;
}

/** Applies a language everywhere at once and remembers it for the next load (the saved account preference stays the source of truth). */
export function setLanguage(next: Language) {
  init();
  if (next === current) return;
  current = next;
  try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* best effort */ }
  listeners.forEach((l) => l());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, getLanguage, () => 'fr');
}

export type TFunction = ((key: string, vars?: Vars) => string) & { language: Language };

/** `const t = useT(); t('Nom')` — the French text is the key; `{name}` and `{count, plural, one {…} other {…}}` are filled from `vars`. */
export function useT(): TFunction {
  const language = useLanguage();
  const fn = useCallback((key: string, vars?: Vars) => translate(language, key, vars), [language]);
  return useMemo(() => Object.assign(fn, { language }), [fn, language]);
}

/** BCP 47 locale of the current language, for `toLocaleDateString` and `Intl`. */
export function useLocale(): string {
  return localeOf(useLanguage());
}

/** Outside a component (an event handler, a plain function): the current language is read when it is called. */
export function tr(key: string, vars?: Vars): string {
  return translate(getLanguage(), key, vars);
}
export const currentLocale = (): string => localeOf(getLanguage());
