// Which application this build is: the SaaS (default) or the platform-administration console (docs/admin-console.md).
// Same code base, two builds and two origins — NEXT_PUBLIC_APP_SURFACE is inlined at build time. The surface only decides what
// a build SERVES; the security boundary is the API (an admin route accepts only the console's own session, PlatformAdminGuard).

export type AppSurface = 'saas' | 'admin';

export function surfaceOf(value: string | undefined): AppSurface {
  return value === 'admin' ? 'admin' : 'saas';
}

export const APP_SURFACE: AppSurface = surfaceOf(process.env.NEXT_PUBLIC_APP_SURFACE);
export const IS_ADMIN_SURFACE = APP_SURFACE === 'admin';
/** Where an unauthenticated visitor signs in on this surface. */
export const LOGIN_PATH = IS_ADMIN_SURFACE ? '/admin/login' : '/login';

export type SurfaceRoute = { action: 'next' } | { action: 'not-found' } | { action: 'redirect'; to: string };

const isAdminPath = (pathname: string) => pathname === '/admin' || pathname.startsWith('/admin/');

/**
 * The SaaS build never serves the console (404, nothing advertised); the console build serves only the console — any other
 * page sends to its home. `/imported-templates/*` stays reachable on both: template previews load their images through it.
 */
export function routeForSurface(pathname: string, surface: AppSurface): SurfaceRoute {
  if (surface === 'saas') return isAdminPath(pathname) ? { action: 'not-found' } : { action: 'next' };
  if (isAdminPath(pathname) || pathname.startsWith('/imported-templates/')) return { action: 'next' };
  return { action: 'redirect', to: '/admin' };
}
