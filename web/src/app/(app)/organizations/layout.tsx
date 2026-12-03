"use client";

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { homePath } from '../../../lib/home-path';
import { hasPortfolio } from '../../../lib/portfolio-nav';
import type { MyOrganization } from '../../../components/OrgSwitcher';
import { PageLoading } from '../../../components/portfolio/PortfolioShell';

/**
 * The console is for a cabinet, or for someone who belongs to two organisations or more. An account with a single organisation has no portfolio: its one
 * organisation is the whole product it is in, and every page here would compare it with nothing. It is sent back to its own home instead of a console of one.
 */
export default function OrganizationsLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();
  const { data: mine, isError } = useQuery<MyOrganization[]>({ queryKey: ['organizations', 'mine'], queryFn: () => apiFetch('/organizations/mine'), staleTime: 60_000 });
  // An error leaves the page open (the lists say it themselves): sending someone away because a request failed would hide the console from a cabinet.
  const decided = Boolean(user) && (mine !== undefined || isError);
  const allowed = !decided || isError || hasPortfolio(user?.canCreateOrganizations, mine?.length);
  useEffect(() => { if (decided && !allowed) router.replace(homePath(user?.permissions)); }, [decided, allowed, router, user?.permissions]);
  if (!decided || !allowed) return <PageLoading />;
  return <>{children}</>;
}
