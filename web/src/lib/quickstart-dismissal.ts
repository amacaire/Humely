// "Not now" on the quick start, remembered per member and per organisation in this browser. A per-viewer convenience: the
// quick start stays one click away (the rocket of the top bar), so losing this (private window, cleared data) only means
// the welcome window shows once more — never a lost setting.

const key = (organizationId: string, userId: string) => `humely_quickstart_dismissed:${organizationId}:${userId}`;

export function isQuickStartDismissed(organizationId: string | undefined, userId: string | undefined): boolean {
  if (!organizationId || !userId || typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(key(organizationId, userId)) === '1';
  } catch {
    return false;
  }
}

export function rememberQuickStartDismissed(organizationId: string | undefined, userId: string | undefined): void {
  if (!organizationId || !userId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key(organizationId, userId), '1');
  } catch {
    // Storage unavailable: the window simply shows again next time.
  }
}
