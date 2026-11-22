import { CANCELLABLE_STATUSES, deliveryOutcome, FAILABLE_STATUSES, maySend, PAUSABLE_STATUSES, statusesBelow } from './delivery-state';

describe('campaign delivery state rules', () => {
  it('lets the worker send only for a queued or running campaign', () => {
    expect(maySend('QUEUED')).toBe(true);
    expect(maySend('RUNNING')).toBe(true);
    for (const status of ['DRAFT', 'SCHEDULED', 'PAUSED', 'CANCELLED', 'COMPLETED', 'FAILED', null, undefined]) expect(maySend(status)).toBe(false);
  });

  it('never lets a late failure overwrite a person’s decision or a finished delivery', () => {
    for (const status of ['PAUSED', 'CANCELLED', 'COMPLETED', 'FAILED']) expect(FAILABLE_STATUSES as readonly string[]).not.toContain(status);
  });

  it('pauses only what is sending, cancels anything not finished', () => {
    expect([...PAUSABLE_STATUSES]).toEqual(['QUEUED', 'RUNNING']);
    expect(CANCELLABLE_STATUSES as readonly string[]).not.toContain('COMPLETED');
    expect(CANCELLABLE_STATUSES as readonly string[]).not.toContain('CANCELLED');
    expect(CANCELLABLE_STATUSES as readonly string[]).toContain('PAUSED');
  });

  it('fails a delivery only when nothing at all was sent for the campaign', () => {
    expect(deliveryOutcome(0, 3)).toBe('FAILED');
    expect(deliveryOutcome(1, 3)).toBe('COMPLETED');
    // A resumed or retried job that had nothing left to send still completes the campaign.
    expect(deliveryOutcome(5, 0)).toBe('COMPLETED');
    expect(deliveryOutcome(0, 0)).toBe('COMPLETED');
  });

  it('moves a recipient forward only', () => {
    expect(statusesBelow('CLICKED')).toEqual(['PENDING', 'SENT', 'DELIVERED', 'OPENED']);
    expect(statusesBelow('REPORTED')).toContain('CLICKED');
    expect(statusesBelow('CLICKED')).not.toContain('REPORTED');
    expect(statusesBelow('SENT')).toEqual(['PENDING']);
  });
});
