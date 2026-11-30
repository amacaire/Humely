'use client';

import { useEffect } from 'react';

const FLASH = 'settings-flash';

/**
 * Brings the setting named by an anchor into view and marks it for a moment, so that a search result lands on the right field and not just on
 * the right page. The anchor may not exist yet (the page loads its data first): it is looked for again for a few seconds. Returns a cancel function.
 */
export function focusSetting(id: string): () => void {
  // A page whose setting sits in a hidden tab or panel listens for this and shows it before the lookup below.
  window.dispatchEvent(new CustomEvent('settings:reveal', { detail: { id } }));
  let tries = 0;
  let flashTimer: number | undefined;
  const find = () => {
    const el = document.getElementById(id);
    if (!el) {
      if (++tries < 40) timer = window.setTimeout(find, 100);
      return;
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.classList.remove(FLASH);
    // Restart the mark if it is already running.
    void el.offsetWidth;
    el.classList.add(FLASH);
    flashTimer = window.setTimeout(() => el.classList.remove(FLASH), 2600);
  };
  let timer = window.setTimeout(find, 0);
  return () => { window.clearTimeout(timer); window.clearTimeout(flashTimer); };
}

/** A settings page opened on an anchor (`/settings/…#id`): lands on that setting once the page has drawn it. */
export function useSettingsDeepLink(pathname: string | null) {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (!id) return;
    return focusSetting(id);
  }, [pathname]);
}
