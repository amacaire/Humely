"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Training programs moved from here to the bare /programs route (with the old /programs — simulation automation —
 * moving to /automatisation), so the two are never nested one inside the other again. This redirect only exists
 * for an old bookmark or external link. */
export default function FormationsProgramsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/programs'); }, [router]);
  return null;
}
