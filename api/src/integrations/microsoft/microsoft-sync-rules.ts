/** Pure rules of the directory sync — kept apart from the Nest service so Jest can load them (see README, ESM limitation). */

/** Cadences offered for the automatic sync, in hours. */
export const AUTO_SYNC_INTERVALS = [1, 6, 24] as const;
export const DEFAULT_AUTO_SYNC_INTERVAL = 6;
export const isAutoSyncInterval = (value: unknown): value is (typeof AUTO_SYNC_INTERVALS)[number] =>
  (AUTO_SYNC_INTERVALS as readonly unknown[]).includes(value);

/** Next automatic run: right away when never synced, else one interval after the last sync (manual or automatic). */
export function nextAutoSyncAt(connection: { autoSyncEnabled: boolean; autoSyncIntervalHours: number; lastSyncAt: Date | null }, now = new Date()): Date | null {
  if (!connection.autoSyncEnabled) return null;
  if (!connection.lastSyncAt) return now;
  return new Date(connection.lastSyncAt.getTime() + connection.autoSyncIntervalHours * 3_600_000);
}

/**
 * The status a sync gives a linked person, or null to leave it alone. The directory decides only when ITS state changes
 * (account disabled → inactive, enabled again → active); between two changes the choice made in Humely stands, so a person an
 * administrator deactivated is not silently put back into campaigns by the next sync. Unknown previous state (linked before this
 * rule): only the safe direction applies — a disabled account is deactivated, an enabled one is not reactivated.
 */
export function statusAfterSync(previousDirectoryActive: boolean | null, directoryActive: boolean): 'ACTIVE' | 'INACTIVE' | null {
  if (previousDirectoryActive === directoryActive) return null;
  if (!directoryActive) return 'INACTIVE';
  return previousDirectoryActive === false ? 'ACTIVE' : null;
}

/** Above this share of the linked people disappearing in one run, nobody is deactivated automatically (see planDepartures). */
export const MASS_REMOVAL_SHARE = 0.2;
export const MASS_REMOVAL_MIN = 10;

/**
 * People linked to Humely that the directory no longer returns (deleted accounts) are deactivated — reversible, and they stop
 * receiving campaigns. A sudden mass disappearance looks like a wrong tenant or a permission change rather than real departures,
 * so then nobody is touched and an administrator is warned instead.
 */
export function planDepartures(linkedCount: number, missingIds: string[]): { deactivate: string[]; held: number } {
  const missing = [...new Set(missingIds)];
  if (missing.length === 0) return { deactivate: [], held: 0 };
  const wholeDirectoryGone = linkedCount >= 3 && missing.length >= linkedCount;
  const massRemoval = missing.length >= MASS_REMOVAL_MIN && missing.length / linkedCount > MASS_REMOVAL_SHARE;
  if (wholeDirectoryGone || massRemoval) return { deactivate: [], held: missing.length };
  return { deactivate: missing, held: 0 };
}
