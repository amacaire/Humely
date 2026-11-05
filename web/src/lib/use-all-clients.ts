"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from './api';
import type { OrgStatus, PortfolioResponse, Role } from './portfolio-view';

export type PickerClient = { id: string; name: string; status: OrgStatus; role: Role; tags: string[]; homonym: boolean };
const PAGE = 100;
/** An account never belongs to more than 1 000 organisations (api: SAFETY_LIMIT): ten pages of a hundred read them all. */
const MAX_PAGES = 10;

/**
 * Every open client of the account (active and suspended), for choosing which ones an action reaches. Read page by page from the same
 * server-side list as the portfolio — a hundred at a time — because a picker needs the names of ALL of them, which the paged portfolio does not hold.
 */
export function useAllClients(enabled = true) {
  return useQuery<PickerClient[]>({
    queryKey: ['portfolio-all-clients'],
    enabled,
    staleTime: 30_000,
    queryFn: async () => {
      const out: PickerClient[] = [];
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const res = await apiFetch<PortfolioResponse>(`/portfolio?pageSize=${PAGE}&page=${page}`);
        out.push(...res.items.map((i) => ({ id: i.id, name: i.name, status: i.status, role: i.role, tags: i.tags, homonym: Boolean(i.homonym) })));
        if (page >= res.pages) break;
      }
      return out;
    },
  });
}
