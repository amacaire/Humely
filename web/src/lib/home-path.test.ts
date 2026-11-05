import { describe, expect, it } from 'vitest';
import { FALLBACK_HOME, homePath } from './home-path';

describe('home path', () => {
  it('is the dashboard for whoever may open it', () => {
    expect(homePath(['analytics.view', 'campaigns.view'])).toBe('/dashboard');
  });
  it('is the first page a member without the dashboard can open, never a 403', () => {
    // A custom "Support RH" role: employees and training only.
    expect(homePath(['employees.view', 'training.view'])).toBe('/formations');
    expect(homePath(['campaigns.view', 'reports.view'])).toBe('/campaigns');
    expect(homePath(['gamification.view'])).toBe('/gamification');
  });
  it('falls back to the personal account settings, which every member has', () => {
    expect(homePath([])).toBe(FALLBACK_HOME);
    expect(homePath(undefined)).toBe('/settings/account/profile');
  });
});
