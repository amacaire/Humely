import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';

/** Shared by AuthService.signup() and OrganizationsService.create() — every place a brand new
 * organization is created, whichever entry point, gets the same slugging + collision handling. */
export async function generateUniqueSlug(database: DatabaseService, name: string): Promise<string> {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80) || 'organisation';

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = attempt === 0 ? base : `${base}-${randomUUID().slice(0, 6)}`;
    const [existing] = await database.client
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, candidate));
    if (!existing) return candidate;
  }

  return `${base}-${randomUUID().slice(0, 8)}`;
}
