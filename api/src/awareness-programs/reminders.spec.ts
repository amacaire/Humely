import { reminderCutoff } from './reminders';

describe('reminderCutoff', () => {
  it('points back the chosen number of days from now', () => {
    const now = new Date('2026-10-10T09:00:00Z');
    expect(reminderCutoff(now, 7).toISOString()).toBe('2026-10-03T09:00:00.000Z');
  });
});
