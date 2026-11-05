"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth-context';
import { firstConfigurationHref } from '../../../../components/settings/settings-nav';

/** "Configuration" opens on the first section this member may open (the layout explains a refusal when there is none). */
export default function OrganizationSettingsIndex() {
  const router = useRouter();
  const { hasPermission } = useAuth();
  const target = firstConfigurationHref(hasPermission);
  useEffect(() => { if (target) router.replace(target); }, [router, target]);
  return null;
}
