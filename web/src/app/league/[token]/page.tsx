"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Heart, Home, Scale } from 'lucide-react';
import { OrgBrand, type PublicBranding } from '../../../components/brand/OrgBrand';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { TeamBoard } from '../../../components/gamification/TeamBoard';
import { LeagueHub } from '../../../components/league/LeagueHub';
import { NoticeView } from '../../../components/league/NoticeView';
import { PublicApiError } from '../../../lib/api';
import { portalLinkApi } from '../../../lib/employee-portal';
import { leagueApi } from '../../../lib/gamification-api';
import type { LeagueView, Period } from '../../../lib/gamification-types';

type Enabled = Extract<LeagueView, { enabled: true }>;
const ONBOARDING_KEY = 'humely_league_onboarded';

const readFlag = () => { try { return window.localStorage.getItem(ONBOARDING_KEY) === '1'; } catch { return true; } };
const writeFlag = () => { try { window.localStorage.setItem(ONBOARDING_KEY, '1'); } catch { /* private mode: the card simply shows again */ } };

function Shell({ children, branding }: { children: React.ReactNode; branding?: PublicBranding | null }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl space-y-6">
        <header><OrgBrand branding={branding} product="Cyber League" /></header>
        {children}
      </div>
    </main>
  );
}

function Notice({ title, children, branding }: { title: string; children: React.ReactNode; branding?: PublicBranding | null }) {
  return (
    <Shell branding={branding}>
      <div role="status" className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <h1 className="text-lg font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{children}</p>
      </div>
    </Shell>
  );
}

/** /league/:token — an employee's personal progression. The secret token is the only identifier; nothing negative is ever shown. */
export default function LeaguePage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const period: Period = 'month';
  const [season, setSeason] = useState<string | undefined>();
  const [welcome, setWelcome] = useState(false);
  const viewed = useRef(false);

  const { data, error, isLoading, refetch } = useQuery<LeagueView, PublicApiError>({
    queryKey: ['league', token, period, season ?? 'current'],
    queryFn: () => leagueApi.get(token, period, season),
    retry: false,
    placeholderData: (previous) => previous,
  });

  useEffect(() => {
    const id = requestAnimationFrame(() => setWelcome(!readFlag()));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    if (data?.enabled && !viewed.current) {
      viewed.current = true;
      void leagueApi.activity(token, 'GAMIFICATION_VIEWED');
    }
  }, [data, token]);

  const start = useMutation({
    mutationFn: (slug: string) => leagueApi.startChallenge(token, slug),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['league', token] }),
  });

  const [noticeOpen, setNoticeOpen] = useState(false);
  const notice = useQuery({ queryKey: ['league', token, 'notice'], queryFn: () => leagueApi.notice(token), enabled: noticeOpen, retry: false });

  const myPortal = useMutation({
    // This page's link comes from a simulation e-mail and may have been forwarded: the space's link only goes to the person's own address.
    mutationFn: () => portalLinkApi.fromLeague(token),
  });

  if (isLoading && !data) return <Shell><div role="status" aria-live="polite" className="h-64 animate-pulse rounded-3xl bg-slate-200/60 motion-reduce:animate-none"><span className="sr-only">Chargement de votre progression…</span></div></Shell>;
  if (error && !data) {
    if (error.status === 410 || error.status === 404) return <Notice title={error.code === 'EXPIRED' ? 'Ce lien a expiré' : 'Ce lien n’est plus valide'}>Retrouvez votre progression depuis <Link href="/mon-espace" className="font-semibold text-violet-700 underline">votre espace</Link> : indiquez votre adresse, le lien vous est envoyé par e-mail.</Notice>;
    return <Notice title="Impossible de charger votre progression"><button type="button" onClick={() => void refetch()} className="mt-2 min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white">Réessayer</button></Notice>;
  }
  if (!data) return null;
  if (!data.enabled) return <Notice branding={data.branding} title="La Cyber League n’est pas activée">Votre organisation n’a pas activé cette fonctionnalité pour le moment. Vos bons réflexes comptent, avec ou sans points.</Notice>;

  const d: Enabled = data;
  const hub = d.hub;
  const hasTeams = d.settings.leaderboard && d.settings.leaderboardTeams;

  return (
    <Shell branding={d.branding}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Bonjour {d.firstName}</h1>
        <p className="mt-1 text-sm text-slate-600">Voici votre progression. Chaque bon réflexe compte, sans pression.</p>
      </div>

      {welcome && (
        <section aria-label="Bienvenue" className="lx-rise rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="flex items-center gap-2 text-sm font-bold text-emerald-900"><Heart size={15} aria-hidden />Bienvenue dans la Cyber League</p>
          <p className="mt-1.5 text-sm leading-6 text-emerald-900/90">Votre objectif n’est pas d’être parfait, mais de progresser. Vous gagnez des points quand vous signalez un message suspect, terminez une formation, ou ne cliquez pas sur une simulation. Chaque mois, une nouvelle saison repart de zéro. Apparaître dans le classement est un choix : vous pouvez participer, ou garder vos points pour vous.</p>
          <button type="button" onClick={() => { writeFlag(); setWelcome(false); }} className="mt-3 min-h-10 rounded-xl bg-emerald-700 px-4 text-xs font-semibold text-white outline-offset-2 hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-600">J’ai compris</button>
        </section>
      )}

      {!d.hasActivity && (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600">Votre parcours démarre avec votre première simulation ou formation : rien à préparer. Vous verrez ici vos points, votre position, vos badges et vos défis.</p>
      )}

      {hub.enabled ? (
        <LeagueHub
          hub={hub}
          personal={d}
          scope={token.slice(0, 12)}
          onSeason={(key) => { setSeason(key); void leagueApi.activity(token, 'LEADERBOARD_FILTER_CHANGED', { filter: key }); }}
          onStartChallenge={(slug) => start.mutate(slug)}
          startingChallenge={start.isPending}
          onBadgeView={(b) => void leagueApi.activity(token, 'BADGE_VIEWED', { slug: b.slug })}
        >
          {hasTeams && (
            <section aria-labelledby="league-teams" className="space-y-3">
              <h2 id="league-teams" className="text-lg font-bold text-slate-950">Équipes</h2>
              <TeamBoard view={d.leaderboard.teams} />
            </section>
          )}
        </LeagueHub>
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">Les points sont désactivés dans votre organisation : les saisons et le podium ne sont pas disponibles.</p>
      )}

      <button type="button" disabled={myPortal.isPending} onClick={() => myPortal.mutate()} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60"><span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><Home size={17} /></span>{myPortal.isPending ? 'Envoi…' : 'Recevoir le lien de Mon espace par e-mail'}</button>
      <p className="px-1 text-sm text-slate-600">Pour rejoindre ou quitter le classement, ouvrez Mon espace : ce choix ne se fait qu’avec le lien reçu à votre adresse.</p>
      {myPortal.data?.sent && <p role="status" className="px-1 text-sm text-slate-600">Le lien de votre espace vient de partir vers votre adresse professionnelle.</p>}
      {(myPortal.isError || myPortal.data?.sent === false) && <p role="alert" className="px-1 text-sm text-rose-700">L’envoi n’a pas abouti. Réessayez plus tard ou contactez votre équipe informatique.</p>}
      <details onToggle={(e) => setNoticeOpen((e.target as HTMLDetailsElement).open)} className="group rounded-2xl border border-slate-200 bg-white p-4">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden"><span className="flex items-center gap-2"><Scale size={16} aria-hidden className="text-violet-700" />Vos données et vos droits</span><ChevronDown size={18} aria-hidden className="text-slate-400 transition group-open:rotate-180 motion-reduce:transition-none" /></summary>
        <div className="mt-3">
          {notice.data ? <NoticeView notice={notice.data} /> : notice.isError ? <p className="text-sm text-slate-600">Impossible de charger la note d’information.</p> : <p className="text-sm text-slate-500">Chargement…</p>}
        </div>
      </details>
      <p className="pb-6 text-center text-xs text-slate-400">Ces points récompensent vos bonnes pratiques. Les conditions d’utilisation d’Humely interdisent à votre organisation de s’en servir pour sanctionner qui que ce soit.</p>
    </Shell>
  );
}
