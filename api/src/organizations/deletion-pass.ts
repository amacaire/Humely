// Pure module (Jest-testable): one nightly pass over the organisations that asked for their deletion. The NestJS wiring lives in organization-deletion-scheduler.service.ts.
import { AUTOMATIC_DELETION_ACTOR, deletionReminderDue, isDeletionDue } from './deletion-schedule';

/** A bound on one pass: a burst of overdue requests (a long outage, a bulk import of old requests) is worked through over a few nights, never wiped in one go. */
export const MAX_DELETIONS_PER_PASS = 10;

export type PendingDeletion = { id: string; name: string; requestedAt: string; requestedBy: string | null; scheduledDeletionAt: string };
export type DeletionPass = { deleted: string[]; failed: string[]; reminded: string[]; postponed: number };

export type DeletionPassDeps = {
  listPending: () => Promise<PendingDeletion[]>;
  /** The real, irreversible deletion (OrganizationDeletionService.executeDeletion): it refuses an organisation that has no request. */
  executeDeletion: (organizationId: string) => Promise<void>;
  alert: (organizationId: string, input: { audience: 'MANAGERS'; type: 'ORGANIZATION_DELETION'; title: string; lines: string[]; actorEmail: string; link: string }) => Promise<unknown>;
  logger: { log: (message: string) => void; warn: (message: string) => void; error: (message: string) => void };
};

/**
 * Carries out the deletion of every organisation whose owner asked for it and did not cancel within the 30 days, and reminds the people who manage the others as the day comes closer.
 * Nothing here decides what is erased: this only brings the moment. A failure (the payment provider unreachable, say) leaves that organisation untouched and pending — the next
 * night tries again — and never stops the others.
 */
export async function runDeletionPass(deps: DeletionPassDeps, now: Date): Promise<DeletionPass> {
  const pass: DeletionPass = { deleted: [], failed: [], reminded: [], postponed: 0 };
  const pending = (await deps.listPending()).map((p) => ({ id: p.id, requestedAt: new Date(p.requestedAt), scheduledAt: new Date(p.scheduledDeletionAt) }));
  // Oldest requests first: they have waited the longest.
  const due = pending.filter((p) => isDeletionDue(p.requestedAt, now)).sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime());

  for (const request of due.slice(0, MAX_DELETIONS_PER_PASS)) {
    try {
      await deps.executeDeletion(request.id);
      pass.deleted.push(request.id);
      deps.logger.log(`Organization ${request.id} deleted after its ${request.requestedAt.toISOString()} request.`);
    } catch (error) {
      pass.failed.push(request.id);
      deps.logger.error(`Automatic deletion of organization ${request.id} failed — it stays pending and will be retried: ${error instanceof Error ? error.message : error}`);
    }
  }
  pass.postponed = Math.max(0, due.length - MAX_DELETIONS_PER_PASS);
  if (pass.postponed > 0) deps.logger.warn(`${pass.postponed} overdue deletion(s) left for the next pass (at most ${MAX_DELETIONS_PER_PASS} per pass).`);

  for (const request of pending) {
    const days = deletionReminderDue(request.requestedAt, now);
    if (days === null) continue;
    try {
      await deps.alert(request.id, {
        audience: 'MANAGERS', type: 'ORGANIZATION_DELETION', actorEmail: AUTOMATIC_DELETION_ACTOR, link: '/settings/organization/data',
        title: days === 1 ? 'Suppression de l’organisation : dernier jour pour annuler' : `Suppression de l’organisation dans ${days} jours`,
        lines: [
          `La suppression de l’organisation, demandée le ${request.requestedAt.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })}, sera exécutée automatiquement ${days === 1 ? 'dans la nuit qui vient' : `dans ${days} jours`} : toutes ses données seront définitivement supprimées.`,
          'Un propriétaire peut encore annuler la demande depuis Paramètres → Données & confidentialité. Pensez à exporter les données avant.',
        ],
      });
      pass.reminded.push(request.id);
    } catch (error) {
      deps.logger.warn(`Deletion reminder for organization ${request.id} failed: ${error instanceof Error ? error.message : error}`);
    }
  }
  return pass;
}
