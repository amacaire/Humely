"use client";

import { Suspense } from 'react';
import { GroupsView } from '../../../../components/risk/groups/GroupsView';

/**
 * Maturity group by group. A group measured on too few people — or deducible from other figures shown — is never detailed (nobody can be singled out): the server
 * sends it without a figure, and the page presents it apart, with the reason only. The view (search, filters, order) is read from the address, hence the Suspense.
 */
export default function RiskGroupsPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}>
      <GroupsView />
    </Suspense>
  );
}
