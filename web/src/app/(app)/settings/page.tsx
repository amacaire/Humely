"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth-context';
import { firstConfigurationHref } from '../../../components/settings/settings-nav';

/** Old entry point ("Paramètres", personal and organization mixed). Sends people to the area that concerns them. */
export default function SettingsIndexRedirect() {
  const router = useRouter();
  const { hasPermission } = useAuth();
  useEffect(() => { router.replace(firstConfigurationHref(hasPermission) ?? '/settings/account/profile'); }, [router, hasPermission]);
  return null;
}
