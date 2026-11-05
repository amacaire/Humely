"use client";

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

/**
 * Legacy direct link (bookmarks, old e-mails, any stale `/campaigns/new?...` reference) — campaign
 * creation itself now lives in a step-by-step modal on /campaigns (NewCampaignDialog), the same
 * pattern as /automatisation. Forwards every preset this route used to accept so none of those
 * old links silently lose their target template/group.
 */
function NewCampaignRedirect() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const target = new URLSearchParams({ create: '1' });
    for (const key of ['template', 'name', 'landing', 'group']) {
      const value = params.get(key);
      if (value) target.set(key, value);
    }
    router.replace(`/campaigns?${target.toString()}`);
  }, [router, params]);

  return null;
}

export default function NewCampaignPage() {
  return (
    <Suspense fallback={null}>
      <NewCampaignRedirect />
    </Suspense>
  );
}
