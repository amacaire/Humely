// Pure module (Jest-testable): the campaign status rules the delivery pipeline and the lifecycle endpoints share. Every transition is
// applied by a CONDITIONAL update whose WHERE clause is built from these lists, so a pause, a cancellation, a worker and a retry racing
// each other can never overwrite one another: whichever statement matches the row first wins, the others change nothing.

/** A campaign whose e-mails may be handed to SMTP right now. Anything else (paused, cancelled, failed…) makes the worker stop. */
export const SENDING_STATUSES = ['QUEUED', 'RUNNING'] as const;

/** Sending can be paused as soon as it is engaged, including while the job waits for a worker. */
export const PAUSABLE_STATUSES = ['QUEUED', 'RUNNING'] as const;

/** Every status a campaign can still be cancelled from (a finished or already cancelled one cannot). */
export const CANCELLABLE_STATUSES = ['DRAFT', 'SCHEDULED', 'QUEUED', 'RUNNING', 'PAUSED', 'FAILED'] as const;

/**
 * What `markFailed` may overwrite. Never a cancelled, completed or paused campaign: a person's decision (cancel, pause) and a finished
 * delivery are never rewritten by a late worker. DRAFT is included for the one caller that fails a campaign it has just created and
 * could not launch (an automation cycle with no sending server).
 */
export const FAILABLE_STATUSES = ['DRAFT', 'SCHEDULED', 'QUEUED', 'RUNNING'] as const;

/** Whether the worker may keep sending for this campaign. Checked before every recipient. */
export function maySend(status: string | null | undefined): boolean {
  return status !== null && status !== undefined && (SENDING_STATUSES as readonly string[]).includes(status);
}

/**
 * How a delivery that went to the end ends: FAILED only when nothing at all could be sent for the campaign (counted over the whole
 * campaign, not this job: a job resumed after a pause, or retried, may itself send few e-mails or none).
 */
export function deliveryOutcome(campaignSent: number, jobFailures: number): 'COMPLETED' | 'FAILED' {
  return campaignSent === 0 && jobFailures > 0 ? 'FAILED' : 'COMPLETED';
}

/** Recipient statuses in the order a person moves through them. A status only ever moves forward (see statusesBelow). */
export const RECIPIENT_STATUS_RANK: Record<string, number> = {
  PENDING: 0,
  SENT: 1,
  DELIVERED: 2,
  OPENED: 3,
  CLICKED: 4,
  REPORTED: 5,
};

/** The statuses a recipient may be moved FROM to reach `next`: the WHERE clause that makes "move forward only" atomic. */
export function statusesBelow(next: keyof typeof RECIPIENT_STATUS_RANK): string[] {
  const rank = RECIPIENT_STATUS_RANK[next];
  return Object.entries(RECIPIENT_STATUS_RANK).filter(([, r]) => r < rank).map(([status]) => status);
}
