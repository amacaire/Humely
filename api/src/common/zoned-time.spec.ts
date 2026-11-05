import { getZonedParts, isValidTimeZone, localDay, localDayOf, safeTimeZone, startOfLocalDay, zonedWallClockToUtc } from './zoned-time';

describe('zoned-time', () => {
  it('finds local midnight on both sides of a daylight-saving change', () => {
    expect(startOfLocalDay(2026, 10, 25, 'Europe/Paris').toISOString()).toBe('2026-10-24T22:00:00.000Z'); // still summer time
    expect(startOfLocalDay(2026, 10, 26, 'Europe/Paris').toISOString()).toBe('2026-10-25T23:00:00.000Z'); // winter time
    expect(startOfLocalDay(2026, 3, 29, 'Europe/Paris').toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(startOfLocalDay(2026, 3, 30, 'Europe/Paris').toISOString()).toBe('2026-03-29T22:00:00.000Z');
    expect(startOfLocalDay(2026, 13, 1, 'Europe/Paris').toISOString()).toBe('2026-12-31T23:00:00.000Z'); // month 13 rolls over
  });
  it('round-trips wall-clock times', () => {
    const instant = zonedWallClockToUtc(2026, 7, 14, 9, 30, 'America/New_York');
    expect(instant.toISOString()).toBe('2026-07-14T13:30:00.000Z');
    expect(getZonedParts(instant, 'America/New_York')).toMatchObject({ year: 2026, month: 7, day: 14, hour: 9, minute: 30 });
  });
  it('reads the local calendar day of an instant', () => {
    expect(localDay('2026-10-31T23:30:00Z', 'Europe/Paris')).toBe('2026-11-01');
    expect(localDay('2026-10-31T23:30:00Z', 'UTC')).toBe('2026-10-31');
    expect(localDay(new Date('2026-11-01T03:00:00Z'), 'America/Los_Angeles')).toBe('2026-10-31');
  });
  it('never breaks on an unknown zone', () => {
    expect(isValidTimeZone('Europe/Paris')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(safeTimeZone('Mars/Olympus')).toBe('UTC');
    expect(safeTimeZone(null)).toBe('UTC');
  });
});

describe('localDayOf (cached per quarter hour)', () => {
  it('gives exactly localDay, including around midnight and in zones with :30 / :45 offsets', () => {
    const zones = ['Europe/Paris', 'Asia/Kolkata', 'Asia/Kathmandu', 'America/St_Johns', 'Pacific/Chatham', 'UTC'];
    const start = Date.parse('2026-10-24T00:00:00Z');
    for (const zone of zones) {
      const cached = localDayOf(zone);
      for (let m = 0; m < 3 * 24 * 60; m += 7) {
        const instant = new Date(start + m * 60000 + 13000);
        expect(cached(instant)).toBe(localDay(instant, zone));
      }
    }
  });
});
