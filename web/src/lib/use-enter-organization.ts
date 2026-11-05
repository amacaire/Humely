"use client";

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from './auth-context';
import { homePath } from './home-path';
import { switchFailure } from './portfolio';

/**
 * Entering an organisation from a list or a summary: an explicit action, never implied. The API checks the membership and re-issues the
 * session; only when it answers is anything treated as switched (and every cached answer of the previous organisation is dropped — the auth
 * context does it). One entry at a time. A refusal is said where it happened; a LOST membership (the organisation is no longer in the list) is
 * said above the list through `notice`, because the row it belonged to is about to disappear.
 */
export function useEnterOrganization(onAccessLost?: () => void) {
  const router = useRouter();
  const { user, switchOrganization } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function enter(org: { id: string; name: string }, destination: 'home' | 'settings' | 'members' | 'billing') {
    if (busyId) return;
    setFailure(null);
    setNotice(null);
    setBusyId(org.id);
    try {
      let permissions = user?.permissions;
      if (org.id !== user?.tenantId) {
        const next = await switchOrganization(org.id);
        if (!next) return; // sent to sign in (the organisation requires a second factor this account lacks)
        permissions = next.permissions;
      }
      router.push(destination === 'settings' ? '/settings/organization/general' : destination === 'members' ? '/settings/organization/users' : destination === 'billing' ? '/settings/organization/billing' : homePath(permissions));
    } catch (cause) {
      const { message, accessLost } = switchFailure(cause, org.name);
      if (accessLost) { setNotice(message); onAccessLost?.(); } else setFailure({ id: org.id, message });
    } finally {
      setBusyId(null);
    }
  }

  return { enter, busyId, failure, notice, clearNotice: () => setNotice(null), currentId: user?.tenantId ?? null };
}
