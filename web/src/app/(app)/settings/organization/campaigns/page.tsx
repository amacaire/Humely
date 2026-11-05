"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** There are no organisation-wide campaign defaults (each campaign is set up in its wizard): this former placeholder entry left
 * the menu, and an old link to it lands on the configuration home instead of an empty page. */
export default function OrganizationCampaignsSettingsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/settings/organization'); }, [router]);
  return null;
}
