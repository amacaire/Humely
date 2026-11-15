"use client";

import { ArrowUpRight, BookOpen, Home, Mail, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { publicApiFetch, publicApiUrl } from '../../lib/api';
import type { UiDict } from '../../lib/learning-i18n';
import { leagueApi } from '../../lib/gamification-api';
import { portalLinkApi } from '../../lib/employee-portal';

type SimulationView = { organizationSlug: string };

/**
 * Where « Commencer / Reprendre / Revoir la formation » goes: a redirect resolved fresh on every click (the link to the course is a one-shot token
 * that cannot be handed out in the JSON of this page — see api LearningService.trainingRedirectUrl). There is deliberately no "report" button on the
 * bilan any more: the person is told it was a simulation, so a report from here measured nothing.
 */
export const trainingHref = (token: string) => publicApiUrl(`/public/learning/${encodeURIComponent(token)}/training`);

const tile = 'flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6';
const action = 'mt-auto inline-flex min-h-11 items-center gap-1.5 self-start pt-5 text-sm font-semibold text-(--lx-accent) outline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-(--lx-accent) disabled:opacity-50 dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]';

function Tile({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className={tile}>
      <span aria-hidden className="grid size-10 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--lx-accent)_10%,transparent)] text-(--lx-accent) dark:text-[color-mix(in_srgb,var(--lx-accent)_55%,white)]">{icon}</span>
      <h3 className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-50">{title}</h3>
      <p className="mt-1.5 text-[15px] leading-6 text-slate-600 dark:text-slate-400">{text}</p>
      {children}
    </div>
  );
}

/**
 * What exists for this person, as actions with a label that says what happens: their own space (sent to THEIR address — this page's link may have
 * been forwarded), the Cyber League (offered only when the organisation switched it on: never a dead link) and the organisation's library.
 */
export function LiveFurtherLinks({ token, ui }: { token: string; ui: UiDict }) {
  const { data } = useQuery<SimulationView>({ queryKey: ['simulation', token], queryFn: () => publicApiFetch(`/public/simulation/${encodeURIComponent(token)}`), retry: false });
  const league = useQuery({ queryKey: ['league-enabled', token], queryFn: () => leagueApi.get(token, 'month'), retry: false, staleTime: 60_000 });
  const leagueHref = league.data?.enabled ? `/league/${encodeURIComponent(token)}` : undefined;
  const myPortal = useMutation({ mutationFn: () => portalLinkApi.fromSimulation(token) });
  const l = ui.summary.links;

  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        <Tile icon={<Home size={20} />} title={l.portal.title} text={l.portal.text}>
          <button type="button" onClick={() => myPortal.mutate()} disabled={myPortal.isPending || myPortal.data?.sent === true} className={action}><Mail size={15} aria-hidden />{l.portal.cta}</button>
        </Tile>
        {leagueHref && (
          <Tile icon={<Trophy size={20} />} title={l.league.title} text={l.league.text}>
            <Link href={leagueHref} className={action}>{l.league.cta}<ArrowUpRight size={15} aria-hidden /></Link>
          </Tile>
        )}
        {data?.organizationSlug && (
          <Tile icon={<BookOpen size={20} />} title={l.library.title} text={l.library.text}>
            <Link href={`/learn/${data.organizationSlug}`} className={action}>{l.library.cta}<ArrowUpRight size={15} aria-hidden /></Link>
          </Tile>
        )}
      </div>
      {myPortal.data?.sent && <p role="status" className="text-sm text-slate-700 dark:text-slate-300">{ui.myPortalSent}</p>}
      {(myPortal.isError || myPortal.data?.sent === false) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{ui.myPortalFailed}</p>}
    </div>
  );
}
