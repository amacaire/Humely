"use client";

import { SubscriptionRequiredNotice, isSubscriptionRequired } from '../../../components/billing/SubscriptionRequiredNotice';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { BadgeGrid } from '../../../components/gamification/BadgeGrid';
import { TitleCard } from '../../../components/league/TitleCard';
import { gamificationApi } from '../../../lib/gamification-api';

/** Catalogue of every badge (locked ones included). Secret badges stay "???" until earned. Unlock rates are aggregates, never people. */
export default function AchievementsPage() {
  const { data, isLoading, isError, error } = useQuery({ queryKey: ['gamification', 'badges'], queryFn: gamificationApi.badges });
  const viewed = useRef(false);
  useEffect(() => { if (!viewed.current) { viewed.current = true; void gamificationApi.activity('GAMIFICATION_VIEWED', { filter: 'achievements' }); } }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href="/gamification" className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200">← Cyber League</Link>
        <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Badges & réussites</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Le catalogue complet des badges. Ils récompensent la vigilance, la progression, la formation et la constance — jamais une erreur, et ils ne sont jamais utilisés à des fins disciplinaires.</p>
      </div>
      {isLoading && <div role="status" className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement…</span></div>}
      {isError && isSubscriptionRequired(error) && <SubscriptionRequiredNotice feature="la Cyber League" canManage={false} />}
      {isError && !isSubscriptionRequired(error) && <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">Impossible de charger les badges.</p>}
      {data && !data.enabled && <p className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">Les badges sont désactivés dans cette organisation.</p>}
      {data?.enabled && data.title && <TitleCard holders={data.title.holders} minParticipants={data.title.minParticipants} minScore={data.title.minScore} />}
      {data?.enabled && <BadgeGrid badges={data.badges} onView={(b) => void gamificationApi.activity('BADGE_VIEWED', { slug: b.slug })} />}
    </div>
  );
}
