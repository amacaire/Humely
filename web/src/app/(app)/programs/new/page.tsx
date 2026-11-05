"use client";

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/** Both products moved to a modal opened from their own list (NewAutomationDialog from /automatisation,
 * NewTrainingProgramDialog from /programs) for the same reason the "Démarrage rapide" dialog is a modal rather
 * than a page: it keeps the person in the context of the list they were on. This route still exists so an old
 * bookmark or link keeps working — it just hands off to the right list with `create=1`, which ProgramsView
 * reads once to open the matching dialog itself (see its own doc comment). */
function NewProgramRedirect() {
  const router = useRouter();
  const kind = useSearchParams().get('kind');
  useEffect(() => { router.replace(kind === 'training' ? '/programs?create=1' : '/automatisation?create=1'); }, [router, kind]);
  return null;
}

export default function NewProgramPage() {
  return <Suspense fallback={null}><NewProgramRedirect /></Suspense>;
}
