"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * This page used to mix personal MFA and the organization's MFA policy on one screen — the exact
 * anti-pattern docs/architecture/settings.md exists to fix. Redirects to the personal page (the
 * more common bookmark); the organization policy moved to /settings/organization/security.
 */
export default function LegacySecuritySettingsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/settings/account/security'); }, [router]);
  return null;
}
