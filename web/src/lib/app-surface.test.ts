import { describe, expect, it } from 'vitest';
import { routeForSurface, surfaceOf } from './app-surface';

describe('surfaceOf', () => {
  it('is the SaaS unless explicitly built as the admin console', () => {
    expect(surfaceOf(undefined)).toBe('saas');
    expect(surfaceOf('')).toBe('saas');
    expect(surfaceOf('ADMIN')).toBe('saas');
    expect(surfaceOf('admin')).toBe('admin');
  });
});

describe('routeForSurface', () => {
  it('never serves the console from the SaaS build', () => {
    expect(routeForSurface('/admin', 'saas')).toEqual({ action: 'not-found' });
    expect(routeForSurface('/admin/backups', 'saas')).toEqual({ action: 'not-found' });
    expect(routeForSurface('/admin/login', 'saas')).toEqual({ action: 'not-found' });
    expect(routeForSurface('/admin/formations/x/preview', 'saas')).toEqual({ action: 'not-found' });
  });

  it('serves every other SaaS page as before', () => {
    for (const path of ['/', '/login', '/dashboard', '/campaigns', '/administration-guide', '/adminx']) {
      expect(routeForSurface(path, 'saas')).toEqual({ action: 'next' });
    }
  });

  it('serves only the console from the admin build, everything else going to its home', () => {
    expect(routeForSurface('/admin', 'admin')).toEqual({ action: 'next' });
    expect(routeForSurface('/admin/login', 'admin')).toEqual({ action: 'next' });
    expect(routeForSurface('/admin/scenarios/42', 'admin')).toEqual({ action: 'next' });
    expect(routeForSurface('/imported-templates/a.png', 'admin')).toEqual({ action: 'next' });
    for (const path of ['/', '/login', '/dashboard', '/settings/account', '/adminx']) {
      expect(routeForSurface(path, 'admin')).toEqual({ action: 'redirect', to: '/admin' });
    }
  });
});
