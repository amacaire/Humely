import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizationMembers, organizations } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { InvitationsService } from '../users/invitations.service';
import { UsersService, type ActingUser } from '../users/users.service';
import { BULK_SECTION_LABELS, buildBulkPatch, type BulkSection } from '../organizations/organization-template';
import { MAX_BULK_INVITATIONS, MAX_BULK_ORGANIZATIONS, bulkAuditMetadata, cleanSelection, mfaRefusal, newBatchId, previewHeadline, reasonOf, summarizeBulk, type BulkActionKind, type BulkResult } from './bulk-actions';
import { MFA_REQUIRED_MESSAGE, actingIn, loadAccess, type OrgAccess } from './portfolio-access';
import { PortfolioService } from './portfolio.service';
import { BrandService } from './brand.service';
import { CacheService } from '../common/cache.service';
import { leaderboardCachePrefix } from '../gamification/gamification.service';
import type { Role } from './portfolio-rules';

/** What a handler decides for ONE organisation: the engine adds the organisation's id and name. */
export type OrgVerdict = Omit<BulkResult, 'organizationId' | 'organizationName'>;
export type OrgContext = { access: OrgAccess; acting: ActingUser; dryRun: boolean; batchId: string; can: (permission: string) => boolean };
export type Actor = { sub: string; email: string };

export const ok = (message: string, detail?: Record<string, unknown>): OrgVerdict => ({ outcome: 'OK', message, detail });
export const skipped = (message: string, detail?: Record<string, unknown>): OrgVerdict => ({ outcome: 'SKIPPED', message, detail });
export const refused = (message: string): OrgVerdict => ({ outcome: 'REFUSED', message });

const ROLE_LABEL: Record<Role, string> = { OWNER: 'propriétaire', ADMIN: 'administrateur', ANALYST: 'analyste' };

export type BulkRun = { batchId: string; action: BulkActionKind; dryRun: boolean; headline: string; summary: ReturnType<typeof summarizeBulk>; results: BulkResult[] };

/**
 * GROUPED actions on the portfolio. The one rule: a grouped action is N ordinary actions, never one privileged one.
 *
 * For each organisation, the engine re-reads the caller's OWN membership and effective permissions THERE (never the token's), runs the same
 * checks as the single-organisation action — through the same services — and records its own verdict. One refusal never blocks the others
 * and nothing is all-or-nothing. A preview (`dryRun`) runs the decision without writing, sending or auditing anything. A real run writes
 * one audit entry per organisation the caller belongs to, all carrying the same batch id (an organisation the caller is not part of is
 * answered "not found" and gets no entry: its audit log is not theirs to write in).
 */
@Injectable()
export class PortfolioBulkService {
  private readonly logger = new Logger(PortfolioBulkService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly usersService: UsersService,
    private readonly invitations: InvitationsService,
    private readonly portfolio: PortfolioService,
    private readonly brand: BrandService,
    private readonly cache: CacheService,
  ) {}

  /** The engine: one verdict per organisation, in the order of the selection. */
  async runPerOrganization(actor: Actor, rawIds: unknown, action: BulkActionKind, dryRun: boolean, handler: (ctx: OrgContext) => Promise<OrgVerdict>, auditExtra: Record<string, unknown> = {}, batchId: string = newBatchId()): Promise<BulkRun> {
    const { ids, tooMany } = cleanSelection(rawIds);
    if (ids.length === 0) throw new BadRequestException('Sélectionnez au moins une organisation.');
    if (tooMany) throw new BadRequestException(`Au plus ${MAX_BULK_ORGANIZATIONS} organisations à la fois : affinez la sélection ou procédez en plusieurs fois.`);
    const { byId, mfaEnabled } = await loadAccess(this.database, actor.sub, ids);

    const results: BulkResult[] = [];
    for (const id of ids) {
      const access = byId.get(id);
      if (!access) {
        results.push({ organizationId: id, organizationName: 'Organisation inconnue', outcome: 'REFUSED', message: 'Organisation introuvable, ou accès retiré.' });
        continue;
      }
      let verdict: OrgVerdict;
      try {
        // The client's MFA policy applies to acting there (every grouped action writes, even a status change or an invitation).
        const mfa = mfaRefusal(access, mfaEnabled);
        verdict = mfa ? refused(mfa) : await handler({ access, acting: actingIn(actor, access), dryRun, batchId, can: (permission) => access.permissions.has(permission) });
      } catch (error) {
        const reason = reasonOf(error);
        if (!reason.refused) this.logger.warn(`bulk ${action} failed (org=${id}): ${(error as Error).message}`);
        verdict = { outcome: reason.refused ? 'REFUSED' : 'FAILED', message: reason.message };
      }
      const result: BulkResult = { organizationId: id, organizationName: access.name, ...verdict };
      results.push(result);
      if (!dryRun) await this.record(actor, access, batchId, action, result, auditExtra);
    }
    const summary = summarizeBulk(results);
    return { batchId, action, dryRun, headline: previewHeadline(summary, dryRun), summary, results };
  }

  /** One audit entry for this organisation and this batch. Never lets a failure to write it turn a done action into an error. */
  private async record(actor: Actor, access: OrgAccess, batchId: string, action: BulkActionKind, result: BulkResult, extra: Record<string, unknown>) {
    try {
      await this.audit.record({ organizationId: access.organizationId, actorEmail: actor.email, action: `PORTFOLIO_BULK_${action}`, resourceType: 'portfolio_batch', resourceId: batchId, metadata: bulkAuditMetadata(batchId, action, result, { ...extra, ...result.detail }) });
    } catch (error) {
      this.logger.warn(`bulk audit entry not written (org=${access.organizationId}): ${(error as Error).message}`);
    }
  }

  // ── Inviting ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  async invite(actor: Actor, input: { organizationIds: unknown; emails: string[]; role: Role }, dryRun: boolean): Promise<BulkRun> {
    const { ids } = cleanSelection(input.organizationIds);
    // E-mail to third parties: addresses × organisations is bounded as a whole, not only each factor.
    if (new Set(input.emails.map((e) => e.trim().toLowerCase())).size * ids.length > MAX_BULK_INVITATIONS) {
      throw new BadRequestException(`Au plus ${MAX_BULK_INVITATIONS} invitations par envoi groupé (adresses × organisations) : réduisez l’un ou l’autre.`);
    }
    return this.runPerOrganization(actor, input.organizationIds, 'INVITE', dryRun, async (ctx) => {
      if (!ctx.can('users.create')) return refused('Vous n’avez pas le droit d’inviter des personnes dans cette organisation.');
      if (ctx.access.status !== 'ACTIVE') return refused('Organisation suspendue ou archivée : réactivez-la avant d’y inviter.');
      const statuses: string[] = ctx.dryRun
        ? (await this.invitations.previewInvite(ctx.access.organizationId, ctx.acting, { emails: input.emails, role: input.role })).results.map((r) => r.status)
        : (await this.invitations.invite(ctx.access.organizationId, ctx.acting, { emails: input.emails, role: input.role })).results.map((r) => r.status);
      const sent = statuses.filter((s) => ['SENT', 'REFRESHED', 'NOT_SENT', 'WOULD_SEND', 'WOULD_REFRESH'].includes(s)).length;
      const already = statuses.filter((s) => s === 'ALREADY_MEMBER').length;
      const invalid = statuses.filter((s) => s === 'INVALID').length;
      const notDelivered = statuses.filter((s) => s === 'NOT_SENT').length;
      const detail = { role: input.role, invited: sent, alreadyMember: already, invalid, notDelivered };
      if (sent > 0) {
        const parts = [`${sent} invitation${sent > 1 ? 's' : ''} ${ctx.dryRun ? 'à envoyer' : 'envoyée' + (sent > 1 ? 's' : '')}`, already ? `${already} déjà membre${already > 1 ? 's' : ''}` : null, notDelivered ? `${notDelivered} e-mail non remis (à renvoyer depuis l’organisation)` : null].filter(Boolean);
        return ok(parts.join(' · '), detail);
      }
      if (already > 0 && invalid === 0) return skipped(already > 1 ? 'Déjà membres de cette organisation.' : 'Déjà membre de cette organisation.', detail);
      return refused(statuses.includes('TOO_MANY_SENDS') ? 'Invitation déjà renvoyée le maximum de fois.' : 'Adresse illisible : aucune invitation possible.');
    }, { role: input.role, addressCount: new Set(input.emails.map((e) => e.trim().toLowerCase())).size });
  }

  // ── Removing a person (the departure of a colleague) ────────────────────────────────────────────────────────────────────────────

  async removeMember(actor: Actor, input: { organizationIds: unknown; userId: string }, dryRun: boolean, batchId?: string): Promise<BulkRun> {
    return this.runPerOrganization(actor, input.organizationIds, 'REMOVE_MEMBER', dryRun, async (ctx) => {
      if (!ctx.can('users.delete')) return refused('Vous n’avez pas le droit de retirer des membres dans cette organisation.');
      const preview = await this.usersService.previewRemove(ctx.access.organizationId, ctx.acting, input.userId);
      if (preview.outcome !== 'OK') return { outcome: preview.outcome, message: preview.message };
      if (ctx.dryRun) return ok(`Accès retiré (${ROLE_LABEL[preview.role!]}).`, { role: preview.role });
      // The real removal re-decides everything under its own lock (hierarchy, last owner) and records its own entry.
      await this.usersService.remove(ctx.access.organizationId, ctx.acting, input.userId);
      return ok(`Accès retiré (${ROLE_LABEL[preview.role!]}).`, { role: preview.role, userId: input.userId });
    }, { userId: input.userId }, batchId);
  }

  // ── Suspending, archiving, reactivating ─────────────────────────────────────────────────────────────────────────────────────────

  async setStatus(actor: Actor, input: { organizationIds: unknown; status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED' }, dryRun: boolean): Promise<BulkRun> {
    const label = { ACTIVE: 'réactivée', SUSPENDED: 'suspendue', ARCHIVED: 'archivée' }[input.status];
    return this.runPerOrganization(actor, input.organizationIds, 'SET_STATUS', dryRun, async (ctx) => {
      if (ctx.access.role !== 'OWNER') return refused('Seul le propriétaire peut suspendre, archiver ou réactiver l’organisation.');
      if (ctx.access.status === input.status) return skipped(`Déjà ${label}.`);
      if (ctx.dryRun) return ok(`Serait ${label}.`, { from: ctx.access.status, to: input.status });
      // The single action: it re-reads the role, writes, audits and tells the other owners.
      await this.portfolio.changeStatus(ctx.acting.sub, ctx.acting.email, ctx.access.organizationId, input.status);
      return ok(`Organisation ${label}.`, { from: ctx.access.status, to: input.status });
    }, { to: input.status });
  }

  // ── The cabinet's brand on clients ───────────────────────────────────────────────────────────────────────────────────────────

  /** Makes clients wear a cabinet's identity (or, with `null`, take it off). The cabinet must be one the caller owns or administers; each client needs « Gérer les paramètres » there. */
  async setBrand(actor: Actor, input: { organizationIds: unknown; brandOrganizationId: string | null }, dryRun: boolean): Promise<BulkRun> {
    let cabinetName = '';
    if (input.brandOrganizationId) {
      const cabinet = (await this.brand.cabinetsOf(actor.sub)).find((c) => c.id === input.brandOrganizationId);
      if (!cabinet) throw new NotFoundException('Organisation introuvable.');
      cabinetName = cabinet.name;
    }
    return this.runPerOrganization(actor, input.organizationIds, 'SET_BRAND', dryRun, async (ctx) => {
      if (!ctx.can('organization.settings.manage')) return refused('Vous n’avez pas le droit de modifier les paramètres de cette organisation.');
      if (ctx.access.organizationId === input.brandOrganizationId) return skipped('C’est le cabinet lui-même.');
      const [current] = await this.database.client.select({ brandOrganizationId: organizations.brandOrganizationId }).from(organizations).where(eq(organizations.id, ctx.access.organizationId));
      if ((current?.brandOrganizationId ?? null) === input.brandOrganizationId) return skipped(input.brandOrganizationId ? 'Porte déjà la marque du cabinet.' : 'Ne porte pas la marque d’un cabinet.');
      if (!ctx.dryRun) await this.database.client.update(organizations).set({ brandOrganizationId: input.brandOrganizationId }).where(eq(organizations.id, ctx.access.organizationId));
      return ok(input.brandOrganizationId ? `${ctx.dryRun ? 'Prendrait' : 'Prend'} la marque de « ${cabinetName} ».` : `${ctx.dryRun ? 'Retirerait' : 'Retire'} la marque du cabinet.`, { brand: input.brandOrganizationId });
    }, { brand: input.brandOrganizationId });
  }

  // ── Applying a model's non-sensitive settings ───────────────────────────────────────────────────────────────────────────────────

  async applySettings(actor: Actor, input: { organizationIds: unknown; sourceOrganizationId: string; sections: BulkSection[] }, dryRun: boolean): Promise<BulkRun> {
    if (input.sections.length === 0) throw new BadRequestException('Choisissez au moins un réglage à appliquer.');
    // The model must be an organisation the caller owns or administers — else a 404, like every other stranger's id.
    const [model] = await this.database.client
      .select({ name: organizations.name, sendingHours: organizations.sendingHours, trainingSettings: organizations.trainingSettings, gamificationSettings: organizations.gamificationSettings })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(and(eq(organizationMembers.userId, actor.sub), eq(organizationMembers.organizationId, input.sourceOrganizationId), eq(organizationMembers.status, 'ACTIVE'), inArray(organizationMembers.role, ['OWNER', 'ADMIN'])));
    if (!model) throw new NotFoundException('Organisation modèle introuvable.');
    // Reading the model's settings is acting in the model: its MFA policy applies too.
    if ((await loadAccess(this.database, actor.sub, [input.sourceOrganizationId])).byId.get(input.sourceOrganizationId)?.mfaBlocked) throw new ForbiddenException({ code: 'MFA_SETUP_REQUIRED', message: MFA_REQUIRED_MESSAGE });
    const labels = input.sections.map((s) => BULK_SECTION_LABELS[s]);

    return this.runPerOrganization(actor, input.organizationIds, 'APPLY_SETTINGS', dryRun, async (ctx) => {
      if (ctx.access.organizationId === input.sourceOrganizationId) return skipped('C’est l’organisation modèle.');
      if (!ctx.can('organization.settings.manage')) return refused('Vous n’avez pas le droit de modifier les paramètres de cette organisation.');
      const [target] = await this.database.client.select({ sendingHours: organizations.sendingHours, trainingSettings: organizations.trainingSettings, gamificationSettings: organizations.gamificationSettings })
        .from(organizations).where(eq(organizations.id, ctx.access.organizationId));
      const { patch, changed, missing } = buildBulkPatch(model, target, input.sections);
      if (changed.length === 0) return skipped(missing.length ? `Le modèle n’a rien de défini pour : ${missing.join(', ')}.` : 'Déjà identique au modèle.');
      if (!ctx.dryRun) {
        await this.database.client.update(organizations).set(patch as Partial<typeof organizations.$inferInsert>).where(eq(organizations.id, ctx.access.organizationId));
        // Like a change from the client's own settings page: its cached rankings follow the new switches at once.
        if (patch.gamificationSettings !== undefined) await this.cache.delByPrefix(leaderboardCachePrefix(ctx.access.organizationId));
      }
      return ok(`${ctx.dryRun ? 'Seraient appliqués' : 'Appliqué'} : ${changed.join(', ')}${missing.length ? ` (rien dans le modèle pour : ${missing.join(', ')})` : ''}.`, { sections: changed, model: input.sourceOrganizationId });
    }, { model: input.sourceOrganizationId, sections: labels });
  }
}
