"use client";

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { LinkRequest } from '../../components/portal/LinkRequest';
import { PortalFrame } from '../../components/portal/PortalFrame';
import { organisationHint } from '../../lib/link-request';

function Entry() {
  // `?o=` comes from the e-mail the person clicked (it names the organisation that sent it): only that organisation's link is then asked for.
  const organization = organisationHint(useSearchParams().get('o'));
  return <LinkRequest organization={organization} title="Retrouvez vos formations et vos certificats" description="Indiquez votre adresse professionnelle : nous vous envoyons par e-mail un lien personnel pour accéder à votre espace." />;
}

/** /mon-espace with no link: the page anyone can come back to, whatever happened to their e-mails. */
export default function PortalEntryPage() {
  return (
    <PortalFrame>
      <Suspense fallback={null}><Entry /></Suspense>
    </PortalFrame>
  );
}
