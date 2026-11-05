"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** SMTP is the organization's e-mail infrastructure — kept at its existing, already-built route. */
export default function OrganizationEmailRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/settings/smtp'); }, [router]);
  return null;
}
