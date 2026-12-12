import { and, eq } from 'drizzle-orm';
import type { DatabaseService } from '../db/database.service';
import { organizationMembers, users } from '../db/schema';

/**
 * Who may receive a test message sent from a settings or editor page: the person asking, and the organisation's active members. A test
 * carries text typed by the sender and, without the organisation's own SMTP, leaves through Humely's server: open to any address it would be
 * a relay for outside mail (see `checkTestRecipient`).
 */
export async function allowedTestRecipients(database: DatabaseService, organizationId: string, authorEmail: string): Promise<string[]> {
  const rows = await database.client
    .select({ email: users.email })
    .from(organizationMembers)
    .innerJoin(users, eq(users.id, organizationMembers.userId))
    .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
  return [authorEmail, ...rows.map((r) => r.email)];
}
