import { describe, expect, it } from 'vitest';
import * as api from '../../../api/src/common/geo';
import * as web from './geo';

/** The settings form and the API must offer and accept exactly the same values (no shared package in this monorepo). */
describe('countries and time zones: same lists on both sides', () => {
  it('ISO countries are identical', () => {
    expect([...web.ISO_COUNTRIES]).toEqual([...api.ISO_COUNTRIES]);
  });
  it('suggested time zones per country are identical', () => {
    expect(web.COUNTRY_DEFAULT_TIME_ZONE).toEqual(api.COUNTRY_DEFAULT_TIME_ZONE);
  });
  it('both accept and refuse the same values', () => {
    for (const v of ['Europe/Paris', 'America/Montreal', 'UTC', 'Paris', '', 'x'.repeat(70)]) expect(web.isTimeZone(v)).toBe(api.isTimeZone(v));
    for (const v of ['FR', 'other', 'fr', 'ZZ']) expect(web.isCountryCode(v)).toBe(api.isCountryCode(v));
  });
});
