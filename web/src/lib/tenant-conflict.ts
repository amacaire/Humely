// Pure (Vitest-testable): did ANOTHER tab move the shared session to a different organisation?
// The browser's `storage` event carries the key and the new value; this tab compares the organisation inside it with the one it was showing.

export const USER_STORAGE_KEY = 'humely_user';

/** True when the user stored by another tab belongs to an organisation other than the one this tab shows. Unreadable or empty values are not a conflict. */
export function tenantChangedByOtherTab(event: { key: string | null; newValue: string | null }, shownTenantId: string | null): boolean {
  if (event.key !== USER_STORAGE_KEY || !event.newValue || !shownTenantId) return false;
  try {
    const stored = JSON.parse(event.newValue) as { tenantId?: unknown };
    return typeof stored.tenantId === 'string' && stored.tenantId !== shownTenantId;
  } catch {
    return false;
  }
}
