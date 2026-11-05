import { NextResponse, type NextRequest } from 'next/server';
import { routeForSurface, surfaceOf } from './lib/app-surface';

/**
 * Serves each build only its own pages (lib/app-surface.ts): the SaaS answers 404 on /admin, the admin console redirects
 * anything else to /admin. A routing rule, not the security boundary — that is the API's PlatformAdminGuard.
 */
export function proxy(request: NextRequest) {
  const decision = routeForSurface(request.nextUrl.pathname, surfaceOf(process.env.NEXT_PUBLIC_APP_SURFACE));
  if (decision.action === 'redirect') return NextResponse.redirect(new URL(decision.to, request.url));
  // Rewritten to a path no page answers: the app's own not-found page, with a real 404 status.
  if (decision.action === 'not-found') return NextResponse.rewrite(new URL('/_page-introuvable', request.url), { status: 404 });
  return NextResponse.next();
}

export const config = {
  // Pages only: Next's own assets and public files (anything with an extension) are served as they are.
  matcher: ['/((?!_next/static|_next/image|.*\\..*).*)'],
};
