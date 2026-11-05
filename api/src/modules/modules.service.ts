import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { organizationLockedModules, organizations } from '../db/schema';
import { planById, type PlanId } from '../billing/pricing';
import { type ProductModule, PRODUCT_MODULES } from './product-modules';
import { modulesGrantedByPlan } from './plan-modules';
import { hasProductAccess } from './subscription-access';
import { isOperating, suspendedMessage } from '../organizations/organization-status';

const LABELS: Record<ProductModule, string> = { SIMULATOR: 'Simulateur', TRAINING: 'Académie', RISK: 'Risque humain', SENTINEL: 'Sentinel' };

@Injectable()
export class ModulesService {
  constructor(private readonly database: DatabaseService) {}

  async lockedFor(organizationId: string): Promise<ProductModule[]> {
    const rows = await this.database.client.select({ module: organizationLockedModules.module }).from(organizationLockedModules).where(eq(organizationLockedModules.organizationId, organizationId));
    return rows.map((r) => r.module);
  }

  /** Every organization with the modules locked for it — the Humely team's view of what each client has bought.
   * `requestedPlan` is what the prospect configured on /tarification before signing up (see
   * auth/requested-plan.ts) — surfaced here so it's actually usable by whoever sets up the real commercial
   * terms, instead of sitting unread in a column nobody looks at. */
  async listOrganizations() {
    const orgs = await this.database.client.select({ id: organizations.id, name: organizations.name, requestedPlan: organizations.requestedPlan }).from(organizations).orderBy(asc(organizations.name));
    const locks = await this.database.client.select().from(organizationLockedModules);
    return orgs.map((org) => ({ ...org, locked: locks.filter((l) => l.organizationId === org.id).map((l) => l.module) }));
  }

  /** The single chokepoint every product-module access goes through — whether triggered by an HTTP request
   * (via ModuleGuard), a cron-driven program run, or an AI assistant tool. Three independent gates, checked
   * in order: a module Humely staff explicitly locked (organizationLockedModules — unrelated to billing, can
   * lock out a paying customer too, e.g. for a contractual reason); a module the organization's chosen PLAN
   * simply doesn't include (modules/plan-modules.ts — e.g. the standalone Académie plan never grants
   * SIMULATOR/RISK, self-service, no staff action needed); then whether the subscription is even active at
   * all (see subscription-access.ts for the active/trial/grandfathered rule). The plan gate is new — every
   * plan before 'academie' granted all three modules, so this never changes behavior for an Essentiel/Pro
   * organization or for one that hasn't completed a real checkout yet (subscriptionPlan is null during the
   * whole trial — see modulesGrantedByPlan's own doc comment for why that's deliberately never restrictive). */
  async assertEnabled(organizationId: string, module: ProductModule) {
    const [[locked], [organization]] = await Promise.all([
      this.database.client
        .select({ module: organizationLockedModules.module })
        .from(organizationLockedModules)
        .where(and(eq(organizationLockedModules.organizationId, organizationId), eq(organizationLockedModules.module, module))),
      this.database.client
        .select({ subscriptionStatus: organizations.subscriptionStatus, trialEndsAt: organizations.trialEndsAt, subscriptionPlan: organizations.subscriptionPlan, status: organizations.status })
        .from(organizations)
        .where(eq(organizations.id, organizationId)),
    ]);
    // First gate: an organisation its owner suspended or archived has no module open at all (organizations/organization-status.ts).
    if (organization && !isOperating(organization.status)) {
      throw new AppException('ORGANIZATION_SUSPENDED', suspendedMessage(organization.status), HttpStatus.FORBIDDEN);
    }
    if (locked) {
      throw new AppException('MODULE_NOT_ENABLED', `Le module ${LABELS[module]} n'est pas activé pour votre organisation. Contactez l'équipe Humely.`, HttpStatus.FORBIDDEN);
    }
    if (organization?.subscriptionPlan && !modulesGrantedByPlan(organization.subscriptionPlan).includes(module)) {
      const planName = planById(organization.subscriptionPlan as PlanId).name;
      throw new AppException('MODULE_NOT_INCLUDED_IN_PLAN', `Le module ${LABELS[module]} n'est pas inclus dans votre offre ${planName}. Changez d'offre depuis Paramètres > Abonnement pour y accéder.`, HttpStatus.FORBIDDEN);
    }
    if (organization && !hasProductAccess(organization)) {
      throw new AppException('SUBSCRIPTION_REQUIRED', `Votre période d'essai est terminée. Ajoutez un moyen de paiement pour continuer à utiliser le module ${LABELS[module]}.`, HttpStatus.PAYMENT_REQUIRED);
    }
  }

  /**
   * The subscription gate alone — for paid features that belong to no single module (the Cyber League rewards simulations
   * AND training). Same rule and same 402 as the third gate of assertEnabled (subscription-access.ts).
   */
  async assertProductAccess(organizationId: string, featureLabel: string) {
    const [organization] = await this.database.client
      .select({ subscriptionStatus: organizations.subscriptionStatus, trialEndsAt: organizations.trialEndsAt, status: organizations.status })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (organization && !isOperating(organization.status)) {
      throw new AppException('ORGANIZATION_SUSPENDED', suspendedMessage(organization.status), HttpStatus.FORBIDDEN);
    }
    if (organization && !hasProductAccess(organization)) {
      throw new AppException('SUBSCRIPTION_REQUIRED', `Votre période d'essai est terminée. Ajoutez un moyen de paiement pour continuer à utiliser ${featureLabel}.`, HttpStatus.PAYMENT_REQUIRED);
    }
  }

  async setLocked(organizationId: string, module: ProductModule, locked: boolean, actorId: string) {
    if (locked) {
      await this.database.client
        .insert(organizationLockedModules)
        .values({ organizationId, module, lockedBy: actorId })
        .onConflictDoNothing();
    } else {
      await this.database.client.delete(organizationLockedModules).where(and(eq(organizationLockedModules.organizationId, organizationId), eq(organizationLockedModules.module, module)));
    }
    return this.lockedFor(organizationId);
  }

  isProductModule(value: string): value is ProductModule {
    return (PRODUCT_MODULES as readonly string[]).includes(value);
  }
}
