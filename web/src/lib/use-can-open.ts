"use client";

import { useAuth } from './auth-context';
import { canAccessPath } from './route-access';

/**
 * "May this member open that address?" — for every shortcut, tile and call-to-action that links to a module. A link to a page the member cannot
 * open is not shown: same rule, same data as the menus and the page guard (lib/route-access.ts).
 */
export function useCanOpen(): (href: string) => boolean {
  const { user, hasPermission } = useAuth();
  const isPlatformAdmin = Boolean(user?.isPlatformAdmin);
  return (href: string) => canAccessPath(href, hasPermission, isPlatformAdmin);
}
