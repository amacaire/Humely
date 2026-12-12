import { and, eq, inArray, or } from 'drizzle-orm';
import type { DatabaseService } from '../../db/database.service';
import { employees } from '../../db/schema';
import { directoryErasureKey, emailErasureKey } from '../../employees/erasure-keys';

/**
 * The directory ids, among `people`, of persons this organisation erased (GDPR): matched on the fingerprints the erasure left on the anonymised row
 * (employees/erasure-keys.ts), by directory identity or by address. Every directory picker and import reads it, so an erased person is never shown
 * as « new », nor imported again from the directory (decision of 2026-12-11).
 */
export async function erasedDirectoryPeople(database: DatabaseService, organizationId: string, provider: string, people: Array<{ externalId: string; email: string }>): Promise<Set<string>> {
  if (people.length === 0) return new Set();
  const byDirectoryKey = new Map(people.map((p) => [directoryErasureKey(organizationId, provider, p.externalId), p.externalId]));
  const byEmailKey = new Map(people.map((p) => [emailErasureKey(organizationId, p.email), p.externalId]));
  const rows = await database.client
    .select({ directory: employees.erasedDirectoryHash, email: employees.erasedEmailHash })
    .from(employees)
    .where(and(eq(employees.organizationId, organizationId), or(inArray(employees.erasedDirectoryHash, [...byDirectoryKey.keys()]), inArray(employees.erasedEmailHash, [...byEmailKey.keys()]))));
  const erased = new Set<string>();
  for (const row of rows) {
    const viaDirectory = row.directory ? byDirectoryKey.get(row.directory) : undefined;
    const viaEmail = row.email ? byEmailKey.get(row.email) : undefined;
    if (viaDirectory) erased.add(viaDirectory);
    if (viaEmail) erased.add(viaEmail);
  }
  return erased;
}
