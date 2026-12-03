import { describe, expect, it } from 'vitest';
import { countryForTimeZone, countryOptions, isCountryCode, isTimeZone, nowInZoneForInput, utcOffsetLabel, wallTimeInZoneToUtc, zoneCity } from './geo';

describe('organisation time zone helpers', () => {
  it('reads a datetime-local value in the organisation zone, not the device one', () => {
    expect(wallTimeInZoneToUtc('2026-01-15T09:00', 'Europe/Paris').toISOString()).toBe('2026-01-15T08:00:00.000Z');
    expect(wallTimeInZoneToUtc('2026-07-15T09:00', 'Europe/Paris').toISOString()).toBe('2026-07-15T07:00:00.000Z');
    expect(wallTimeInZoneToUtc('2026-01-15T09:00', 'America/Toronto').toISOString()).toBe('2026-01-15T14:00:00.000Z');
    expect(wallTimeInZoneToUtc('2026-01-15T09:00', 'UTC').toISOString()).toBe('2026-01-15T09:00:00.000Z');
  });

  it('gets the right offset on both sides of a DST change', () => {
    // Paris switches to summer time on 29 March 2026 at 02:00.
    expect(wallTimeInZoneToUtc('2026-03-28T09:00', 'Europe/Paris').toISOString()).toBe('2026-03-28T08:00:00.000Z');
    expect(wallTimeInZoneToUtc('2026-03-30T09:00', 'Europe/Paris').toISOString()).toBe('2026-03-30T07:00:00.000Z');
  });

  it('gives the current wall time of a zone for an input min', () => {
    expect(nowInZoneForInput('Europe/Paris', new Date('2026-01-15T08:00:00Z'))).toBe('2026-01-15T09:00');
  });

  it('labels zones and countries', () => {
    expect(utcOffsetLabel('UTC')).toBe('UTC+00:00');
    expect(utcOffsetLabel('Asia/Kolkata', new Date('2026-01-15T00:00:00Z'))).toBe('UTC+05:30');
    expect(zoneCity('America/Los_Angeles')).toBe('Los Angeles');
    expect(isTimeZone('Europe/Paris')).toBe(true);
    expect(isTimeZone('Paris')).toBe(false);
    expect(isCountryCode('FR')).toBe(true);
    expect(isCountryCode('other')).toBe(false);
    expect(countryForTimeZone('Europe/Luxembourg')).toBe('LU');
    const options = countryOptions();
    expect(options[0]).toEqual({ value: 'FR', label: 'France' });
    expect(options.find((o) => o.value === 'BE')?.label).toBe('Belgique');
  });
});

describe('summer time', () => {
  it('knows which zones change their offset during the year', async () => {
    const { zoneObservesDst } = await import('./geo');
    expect(zoneObservesDst('Europe/Paris', 2026)).toBe(true);
    expect(zoneObservesDst('America/New_York', 2026)).toBe(true);
    expect(zoneObservesDst('Asia/Tokyo', 2026)).toBe(false);
    expect(zoneObservesDst('UTC', 2026)).toBe(false);
  });
});
