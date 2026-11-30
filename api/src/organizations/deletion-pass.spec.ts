import { MAX_DELETIONS_PER_PASS, runDeletionPass, type PendingDeletion } from './deletion-pass';
import { autoDeletionEnabled, deletionDaysLeft, deletionReminderDue, isDeletionDue } from './deletion-schedule';

const DAY = 86_400_000;
const NOW = new Date('2026-12-30T04:15:00Z');
const daysAgo = (n: number, extraMs = 0) => new Date(NOW.getTime() - n * DAY - extraMs);

describe('deletion period', () => {
  it('is due only once the 30 days have fully elapsed', () => {
    expect(isDeletionDue(daysAgo(30), NOW)).toBe(true);
    expect(isDeletionDue(daysAgo(29, 23 * 3600_000), NOW)).toBe(false);
    expect(isDeletionDue(daysAgo(5), NOW)).toBe(false);
    expect(isDeletionDue(daysAgo(45), NOW)).toBe(true);
  });
  it('counts the days left, a started day counting as a day', () => {
    expect(deletionDaysLeft(daysAgo(0), NOW)).toBe(30);
    expect(deletionDaysLeft(daysAgo(29, 3600_000), NOW)).toBe(1);
    expect(deletionDaysLeft(daysAgo(31), NOW)).toBe(0);
  });
  it('reminds 7 days and 1 day before, once each, and never when due', () => {
    expect(deletionReminderDue(daysAgo(23, 3600_000), NOW)).toBe(7);
    expect(deletionReminderDue(daysAgo(29, 3600_000), NOW)).toBe(1);
    expect(deletionReminderDue(daysAgo(10), NOW)).toBeNull();
    expect(deletionReminderDue(daysAgo(30), NOW)).toBeNull();
  });
});

describe('autoDeletionEnabled', () => {
  it('is on in production and off elsewhere unless asked', () => {
    expect(autoDeletionEnabled({ NODE_ENV: 'production' })).toBe(true);
    expect(autoDeletionEnabled({ NODE_ENV: 'development' })).toBe(false);
    expect(autoDeletionEnabled({})).toBe(false);
  });
  it('can be forced either way', () => {
    expect(autoDeletionEnabled({ NODE_ENV: 'development', ORGANIZATION_AUTO_DELETION: 'true' })).toBe(true);
    expect(autoDeletionEnabled({ NODE_ENV: 'production', ORGANIZATION_AUTO_DELETION: 'false' })).toBe(false);
    expect(autoDeletionEnabled({ NODE_ENV: 'production', ORGANIZATION_AUTO_DELETION: 'maybe' })).toBe(true);
  });
});

describe('runDeletionPass', () => {
  const pending = (id: string, requestedAt: Date): PendingDeletion => ({ id, name: id, requestedAt: requestedAt.toISOString(), requestedBy: 'u', scheduledDeletionAt: new Date(requestedAt.getTime() + 30 * DAY).toISOString() });
  function setup(requests: PendingDeletion[], failing: string[] = []) {
    const executeDeletion = jest.fn(async (id: string) => { if (failing.includes(id)) throw new Error('Stripe unreachable'); });
    const alert = jest.fn(async () => ({ notified: 1, emailed: 1 }));
    const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    const run = () => runDeletionPass({ listPending: async () => requests, executeDeletion, alert, logger }, NOW);
    return { run, executeDeletion, alert, logger };
  }

  it('deletes the organisations whose period has elapsed, and nothing else', async () => {
    const { run, executeDeletion } = setup([pending('due', daysAgo(31)), pending('recent', daysAgo(3))]);
    const pass = await run();
    expect(pass.deleted).toEqual(['due']);
    expect(executeDeletion).toHaveBeenCalledTimes(1);
    expect(executeDeletion).toHaveBeenCalledWith('due');
  });

  it('does nothing when there is no request', async () => {
    const { run, executeDeletion, alert } = setup([]);
    expect(await run()).toEqual({ deleted: [], failed: [], reminded: [], postponed: 0 });
    expect(executeDeletion).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it('keeps going after a failure and leaves that organisation pending for the next night', async () => {
    const { run, executeDeletion, logger } = setup([pending('a', daysAgo(40)), pending('b', daysAgo(35)), pending('c', daysAgo(31))], ['b']);
    const pass = await run();
    expect(pass.deleted).toEqual(['a', 'c']);
    expect(pass.failed).toEqual(['b']);
    expect(executeDeletion).toHaveBeenCalledTimes(3);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('works through the oldest requests first and caps one pass', async () => {
    const many = Array.from({ length: MAX_DELETIONS_PER_PASS + 3 }, (_, i) => pending(`o${i}`, daysAgo(31 + i)));
    const { run, executeDeletion, logger } = setup(many);
    const pass = await run();
    expect(executeDeletion).toHaveBeenCalledTimes(MAX_DELETIONS_PER_PASS);
    expect(pass.postponed).toBe(3);
    expect(logger.warn).toHaveBeenCalled();
    // the oldest request (the last one built) goes first
    expect(executeDeletion.mock.calls[0][0]).toBe(`o${MAX_DELETIONS_PER_PASS + 2}`);
  });

  it('reminds the managers 7 days and 1 day before, never an organisation that is due or far from it', async () => {
    const { run, alert, executeDeletion } = setup([pending('seven', daysAgo(23, 3600_000)), pending('one', daysAgo(29, 3600_000)), pending('far', daysAgo(10)), pending('due', daysAgo(30))]);
    const pass = await run();
    expect(pass.reminded.sort()).toEqual(['one', 'seven']);
    expect(alert).toHaveBeenCalledTimes(2);
    const titles = alert.mock.calls.map((c) => (c as unknown as [string, { title: string }])[1].title);
    expect(titles.some((t) => t.includes('dernier jour'))).toBe(true);
    expect(titles.some((t) => t.includes('dans 7 jours'))).toBe(true);
    expect(executeDeletion).toHaveBeenCalledWith('due');
  });

  it('a failing reminder never blocks the deletions', async () => {
    const { run, alert, executeDeletion } = setup([pending('seven', daysAgo(23, 3600_000)), pending('due', daysAgo(31))]);
    alert.mockRejectedValueOnce(new Error('smtp down'));
    const pass = await run();
    expect(pass.deleted).toEqual(['due']);
    expect(pass.reminded).toEqual([]);
    expect(executeDeletion).toHaveBeenCalledTimes(1);
  });
});
