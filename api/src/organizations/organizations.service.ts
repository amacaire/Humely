import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations, users } from '../db/schema';
import { UpdateOrganizationDto } from '../onboarding/dto';

@Injectable()
export class OrganizationsService {
  constructor(private readonly database: DatabaseService) {}

  async getCurrent(organizationId: string) {
    const [organization] = await this.database.client
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    if (!organization) {
      throw new NotFoundException('Organisation introuvable.');
    }
    return organization;
  }

  async update(organizationId: string, input: UpdateOrganizationDto) {
    const [updated] = await this.database.client
      .update(organizations)
      .set(input)
      .where(eq(organizations.id, organizationId))
      .returning();
    return updated;
  }

  async listMembers(organizationId: string) {
    return this.database.client
      .select({ id: users.id, email: users.email, name: users.name, role: users.role, createdAt: users.createdAt })
      .from(users)
      .where(eq(users.organizationId, organizationId));
  }

  async updateMemberRole(organizationId: string, memberId: string, role: 'OWNER' | 'ADMIN' | 'ANALYST', requesterId: string) {
    if (memberId === requesterId && role !== 'OWNER') {
      throw new ForbiddenException('Vous ne pouvez pas retirer votre propre rôle de propriétaire.');
    }

    const [member] = await this.database.client
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, memberId), eq(users.organizationId, organizationId)));

    if (!member) {
      throw new NotFoundException('Membre introuvable.');
    }

    const [updated] = await this.database.client
      .update(users)
      .set({ role })
      .where(eq(users.id, memberId))
      .returning({ id: users.id, email: users.email, name: users.name, role: users.role });
    return updated;
  }
}
