import { inArray } from 'drizzle-orm';
import { DEFAULT_MIN_GROUP_SIZE, sanitizePrivacySettings } from '../common/privacy-settings';
import type { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import { isBelowThreshold } from '../risk/privacy-guard';

/**
 * Partner views read the stored organisation aggregates directly, not through RiskQueryService. Each client's OWN confidentiality threshold applies to them as well:
 * a stored row is hidden when it was flagged at calculation time OR when it rests on fewer measured people than the client's CURRENT threshold (it may have been
 * raised since, or the row dates from before the organisation was suppressed like a group).
 */
export async function minGroupSizes(database: DatabaseService, organizationIds: string[]): Promise<Map<string, number>> {
  if (organizationIds.length === 0) return new Map();
  const rows = await database.client.select({ id: organizations.id, settings: organizations.privacySettings }).from(organizations).where(inArray(organizations.id, organizationIds));
  return new Map(rows.map((r) => [r.id, sanitizePrivacySettings(r.settings).minGroupSize]));
}

export const hiddenBy = (row: { suppressed?: boolean | null; measuredCount: number }, min: number | undefined) => isBelowThreshold(row, min ?? DEFAULT_MIN_GROUP_SIZE);
