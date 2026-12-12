export type ThemePreference = 'SYSTEM' | 'LIGHT' | 'DARK';

const STORAGE_KEY = 'humely_theme_pref';

/** "Système" isn't a real value to paint the page with — it means "whatever the OS says right
 * now". Resolved once here and re-resolved live by watchSystemTheme() whenever the OS changes
 * while that's still the active choice. */
export function resolveTheme(pref: ThemePreference | undefined): 'light' | 'dark' {
  if (pref === 'DARK') return 'dark';
  if (pref === 'LIGHT') return 'light';
  try {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Writes the resolved theme to <html data-theme>, which every `dark:` utility in the app matches
 * against (see the `@custom-variant dark` rule in globals.css) — and caches the raw preference so
 * the anti-flash script in the root layout can paint the right theme before React even mounts. */
export function applyTheme(pref: ThemePreference | undefined) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = resolveTheme(pref);
  try {
    if (pref) window.localStorage.setItem(STORAGE_KEY, pref);
  } catch {
    // Best-effort only — a private window or blocked storage just means the anti-flash script
    // falls back to "Système" next load, never a broken theme right now.
  }
}

/** While the active preference is "Système", the page should follow the OS live (e.g. it switches
 * to dark at sunset) without a reload. Returns a cleanup function; a no-op when pref isn't SYSTEM. */
export function watchSystemTheme(pref: ThemePreference | undefined, onChange: () => void): () => void {
  if (pref !== 'SYSTEM' || typeof window === 'undefined') return () => {};
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => onChange();
  media.addEventListener('change', handler);
  return () => media.removeEventListener('change', handler);
}

/** Source text for the inline anti-flash script the root layout runs before hydration — reads the
 * last-known preference from localStorage (never the network) so a returning dark-mode user never
 * sees a flash of the light theme while `/me/preferences` is still in flight. Kept as a plain string
 * (not imported code) because it runs in a raw <script> tag outside React's module graph. */
// The public guided tour (/demo/…) is framed by the light marketing page: always light, whatever the visitor's own preference.
export const THEME_INIT_SCRIPT = `(function(){try{if(location.pathname.indexOf('/demo/')===0){document.documentElement.dataset.theme='light';return;}var p=localStorage.getItem('${STORAGE_KEY}');var d=p==='DARK'||((!p||p==='SYSTEM')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';}catch(e){}})();`;
