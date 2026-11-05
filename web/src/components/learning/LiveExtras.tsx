"use client";

import { BookOpen, GraduationCap, Home, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { publicApiFetch, publicApiUrl } from '../../lib/api';
import type { UiDict } from '../../lib/learning-i18n';
import { leagueApi } from '../../lib/gamification-api';
import { portalLinkApi } from '../../lib/employee-portal';

type SimulationView = { organizationSlug: string };

/**
 * The first block of the summary on the live page: the course assigned after the click, when there is one — the one concrete
 * next step. There is deliberately no "report" button on this page any more: the person is told it was a simulation, so a
 * report from here measured nothing (and used to turn a click, or even a submitted form, into a "detection"). How to report
 * a real message in their organisation is shown right below, in the same block (SummaryStep).
 */
export function LiveNextAction({ token, ui, assignedTrainingTitle }: { token: string; ui: UiDict; assignedTrainingTitle: string | null }) {
  if (!assignedTrainingTitle) return null;
  return (
    <a href={publicApiUrl(`/public/learning/${encodeURIComponent(token)}/training`)} className="lx-rise flex min-h-11 items-center gap-3 rounded-2xl border-2 border-(--lx-accent) bg-(--lx-accent)/5 p-4 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:brightness-95">
      <GraduationCap size={18} className="shrink-0 text-(--lx-accent)" aria-hidden />
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-(--lx-accent)">{ui.trainingAssignedLabel}</span>
        {ui.trainingCta(assignedTrainingTitle)}
      </span>
      <span className="ml-auto shrink-0" aria-hidden>→</span>
    </a>
  );
}

/**
 * Secondary destinations, folded under "go further": the person's own space, the Cyber League (offered only when the
 * organisation switched it on — never a dead link) and the organisation's awareness library.
 */
export function LiveFurtherLinks({ token, ui }: { token: string; ui: UiDict }) {
  const { data } = useQuery<SimulationView>({ queryKey: ['simulation', token], queryFn: () => publicApiFetch(`/public/simulation/${encodeURIComponent(token)}`), retry: false });
  const league = useQuery({ queryKey: ['league-enabled', token], queryFn: () => leagueApi.get(token, 'month'), retry: false, staleTime: 60_000 });
  const leagueHref = league.data?.enabled ? `/league/${encodeURIComponent(token)}` : undefined;
  // This page's link may have been forwarded: the space's link only ever goes to the person's own address.
  const myPortal = useMutation({ mutationFn: () => portalLinkApi.fromSimulation(token) });
  const row = 'flex min-h-11 w-full items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-left text-sm font-semibold text-slate-800 dark:text-slate-200 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-(--lx-accent) disabled:opacity-50';

  return (
    <div className="space-y-2">
    <div className="grid gap-2 sm:grid-cols-3">
      <button type="button" onClick={() => myPortal.mutate()} disabled={myPortal.isPending} className={row}>
        <Home size={16} className="shrink-0 text-(--lx-accent)" aria-hidden />{ui.myPortalCta}
      </button>
      {leagueHref && <Link href={leagueHref} className={row}><Trophy size={16} className="shrink-0 text-(--lx-accent)" aria-hidden />{ui.cyberLeagueCta}</Link>}
      {data?.organizationSlug && (
        <Link href={`/learn/${data.organizationSlug}`} className={row}><BookOpen size={16} className="shrink-0 text-(--lx-accent)" aria-hidden />{ui.library}</Link>
      )}
    </div>
    {myPortal.data?.sent && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{ui.myPortalSent}</p>}
    {(myPortal.isError || myPortal.data?.sent === false) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{ui.myPortalFailed}</p>}
    </div>
  );
}
