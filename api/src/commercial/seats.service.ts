import { Injectable } from '@nestjs/common';
import { and, count, eq, isNull, notLike } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { employees } from '../db/schema';
import { EntitlementsService } from './entitlements.service';
import { ERASED_EMAIL_SUFFIX, seatStatus, shortfall, type SeatStatus } from './seats';

/** The billable-collaborator predicate (commercial/seats.ts#isBillableEmployee, and the database trigger of migration 0098): ACTIVE, not archived, not an erasure tombstone. */
export const billableEmployeesWhere = (organizationId: string) =>
  and(eq(employees.organizationId, organizationId), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), notLike(employees.email, `%${ERASED_EMAIL_SUFFIX}`));

/**
 * The organisation's headcount against its cap. The CAP itself is enforced by the database trigger (so no code path, present or future, can skip it);
 * this service reads the same numbers for the interface and gives the friendly pre-check that bulk operations (CSV import, directory sync) run before writing.
 */
@Injectable()
export class SeatsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async billableCount(organizationId: string): Promise<number> {
    const [row] = await this.database.client.select({ n: count() }).from(employees).where(billableEmployeesWhere(organizationId));
    return Number(row?.n ?? 0);
  }

  /** The cap as the resolver computes it right now (the database column is its materialised copy, refreshed by EntitlementsService.sync). */
  async status(organizationId: string): Promise<SeatStatus> {
    const [billable, resolved] = await Promise.all([this.billableCount(organizationId), this.entitlements.resolve(organizationId)]);
    return seatStatus(billable, resolved.hasAccess ? resolved.seatLimit : null);
  }

  /** Refuses, with what to do about it, a bulk addition that cannot fit. The trigger would refuse it anyway; this says why before anything is written. */
  async assertRoomFor(organizationId: string, adding: number): Promise<void> {
    if (adding <= 0) return;
    const s = await this.status(organizationId);
    const missing = shortfall(s.billable, s.limit, adding);
    if (missing > 0) {
      throw new AppException(
        'SEAT_LIMIT_EXCEEDED',
        `Votre abonnement couvre ${s.limit} collaborateur${(s.limit ?? 0) > 1 ? 's' : ''} et vous en comptez déjà ${s.billable} : il manque ${missing} place${missing > 1 ? 's' : ''} pour cet ajout. Augmentez l’effectif depuis Paramètres > Abonnement, ou archivez des collaborateurs inactifs.`,
        409,
        { limit: s.limit, billable: s.billable, adding, missing },
      );
    }
  }
}
