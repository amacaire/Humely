"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';

export const MEMBER_AVATARS_KEY = ['member-avatars'] as const;

/**
 * The profile photos of the current organisation's members, by account id (GET /organizations/me/member-avatars) — shown next
 * to a colleague's name. One cached map for every screen: member lists stay light, a photo is fetched once. Invalidate
 * MEMBER_AVATARS_KEY after changing one's own photo.
 */
export function useMemberAvatars(): Record<string, string> {
  const { data } = useQuery<Record<string, string>>({ queryKey: MEMBER_AVATARS_KEY, queryFn: () => apiFetch('/organizations/me/member-avatars'), staleTime: 5 * 60_000 });
  return data ?? {};
}
