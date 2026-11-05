import { afterEach, describe, expect, it, vi } from 'vitest';
import { isQuickStartDismissed, rememberQuickStartDismissed } from './quickstart-dismissal';

describe('quick start dismissal', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const fakeWindow = () => { const store = new Map<string, string>(); vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } }); };

  it('is remembered per organisation and per member', () => {
    fakeWindow();
    expect(isQuickStartDismissed('org-a', 'u1')).toBe(false);
    rememberQuickStartDismissed('org-a', 'u1');
    expect(isQuickStartDismissed('org-a', 'u1')).toBe(true);
    expect(isQuickStartDismissed('org-b', 'u1')).toBe(false);
    expect(isQuickStartDismissed('org-a', 'u2')).toBe(false);
  });
  it('never throws when storage is unavailable (private window, blocked data)', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } });
    expect(() => rememberQuickStartDismissed('org-a', 'u1')).not.toThrow();
    expect(isQuickStartDismissed('org-a', 'u1')).toBe(false);
  });
});
