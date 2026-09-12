import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from './database.service';
import { organizations, users } from './schema';

const demoOrganizationId = '00000000-0000-0000-0000-000000000001';
const demoUserId = '00000000-0000-0000-0000-000000000002';
const demoEmail = 'clara@phishaware.fr';
const demoPasswordHash = '$2b$10$YyTzJl867WlXqVvDW0c67u.nZE.vaqPFiYZfBqrrSXg4mQ2qGfRrG';

@Injectable()
export class DatabaseSeedService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseSeedService.name);

  constructor(private readonly database: DatabaseService) {}

  async onModuleInit() {
    if (!this.database.enabled) return;

    const [organization] = await this.database.client
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, demoOrganizationId));

    if (!organization) {
      await this.database.client.insert(organizations).values({
        id: demoOrganizationId,
        name: 'PhishAware Demo',
        slug: 'phishaware-demo',
      });
    }

    const [user] = await this.database.client
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, demoEmail));

    if (!user) {
      await this.database.client.insert(users).values({
        id: demoUserId,
        organizationId: demoOrganizationId,
        email: demoEmail,
        name: 'Clara Dupont',
        passwordHash: demoPasswordHash,
        role: 'admin',
      });
    }

    this.logger.log(`Database seed ready for ${demoEmail}`);
  }
}
