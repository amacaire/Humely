"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings as SettingsIcon, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BadgeCatalogue } from '../../../components/gamification/BadgeCatalogue';
import { PilotageView } from '../../../components/gamification/pilotage/PilotageView';
import { SubscriptionRequiredNotice, isSubscriptionRequired } from '../../../components/billing/SubscriptionRequiredNotice';
import { LeagueHub } from '../../../components/league/LeagueHub';
import { useAuth } from '../../../lib/auth-context';
import { gamificationApi } from '../../../lib/gamification-api';

const ACTION = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm outline-offset-2 hover:border-violet-300 hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-violet-500 dark:hover:text-violet-300';

type View = 'saison' | 'badges' | 'pilotage';
const VIEWS: { id: View; label: string; short?: string }[] = [{ id: 'saison', label: 'Saison' }, { id: 'badges', label: 'Badges' }, { id: 'pilotage', label: 'Pilotage de l’engagement', short: 'Pilotage' }];
const HREF: Record<View, string> = { saison: '/gamification', badges: '/gamification?vue=badges', pilotage: '/gamification?vue=pilotage' };

/**
 * Cyber League — two views of the same programme, one click apart:
 * « Saison » is the league exactly as employees see it (season → podium → ranking → past months → rules);
 * « Badges » is the catalogue of rewards; « Pilotage » is the managers' monitoring (engagement, impact, levels, teams, challenges). The view lives in the URL (?vue=).
 */
/** The catalogue of badges, in the page: a tab, not a second page. */
function BadgeView() {
  const { data, isLoading, isError, error } = useQuery({ queryKey: ['gamification', 'badges'], queryFn: gamificationApi.badges });
  if (isLoading) return <div role="status" className="h-48 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement des badges…</span></div>;
  if (isError) return isSubscriptionRequired(error) ? <SubscriptionRequiredNotice feature="la Cyber League" canManage={false} /> : <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">Impossible de charger les badges.</p>;
  if (!data?.enabled) return <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300">Les badges sont désactivés dans cette organisation.</p>;
  return <BadgeCatalogue data={data} onView={(b) => void gamificationApi.activity('BADGE_VIEWED', { slug: b.slug })} />;
}

export default function GamificationPage() {
  const { hasPermission } = useAuth();
  const canSettings = hasPermission('organization.settings.manage');
  const router = useRouter();
  const searchParams = useSearchParams();
  const vue = searchParams.get('vue');
  const view: View = vue === 'pilotage' ? 'pilotage' : vue === 'badges' ? 'badges' : 'saison';
  const setView = (next: View) => router.replace(HREF[next], { scroll: false });
  const [season, setSeason] = useState<string | undefined>();
  const viewed = useRef(false);
  const league = useQuery({ queryKey: ['gamification', 'league', season ?? 'current'], queryFn: () => gamificationApi.league(season), placeholderData: (p) => p });

  useEffect(() => {
    if (!viewed.current) { viewed.current = true; void gamificationApi.activity('GAMIFICATION_VIEWED'); }
  }, []);

  const queryClient = useQueryClient();
  // The signed-in user who is also an employee chooses for themself whether they appear in the rankings.
  const participation = useMutation({
    mutationFn: (optIn: boolean) => gamificationApi.setParticipation(optIn),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['gamification', 'league'] }),
  });
  const data = league.data;
  const live = data?.enabled && data.hub.enabled;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Cyber League</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Les bons réflexes de vos équipes transformés en saisons mensuelles : podium, classement et badges. La participation au classement est volontaire, et rien ici ne mesure le risque.</p>
        </div>
        {data?.enabled && (
          <div className="flex flex-wrap gap-2">
            {canSettings && <Link href="/settings/gamification" className={ACTION}><SettingsIcon size={15} aria-hidden />Réglages</Link>}
          </div>
        )}
      </header>

      {live && (
        <nav aria-label="Vues de la Cyber League" className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" onClick={() => setView(v.id)} aria-current={view === v.id ? 'page' : undefined} className={`-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${view === v.id ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>{v.short ? <><span className="sm:hidden" aria-hidden>{v.short}</span><span className="sr-only sm:not-sr-only">{v.label}</span></> : v.label}</button>
          ))}
        </nav>
      )}

      {league.isLoading && !data && <div role="status" className="space-y-5"><div className="h-44 animate-pulse rounded-3xl bg-slate-200/70 dark:bg-slate-700 motion-reduce:animate-none" /><div className="h-72 animate-pulse rounded-3xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><span className="sr-only">Chargement de la Cyber League…</span></div>}
      {league.isError && !data && isSubscriptionRequired(league.error) && <SubscriptionRequiredNotice feature="la Cyber League" canManage={canSettings} />}
      {league.isError && !data && !isSubscriptionRequired(league.error) && <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">Impossible de charger la Cyber League. <button type="button" onClick={() => void league.refetch()} className="font-semibold underline">Réessayer</button></p>}

      {data && !data.enabled && (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <Trophy size={26} aria-hidden className="mx-auto text-slate-300 dark:text-slate-600" />
          <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">La Cyber League est désactivée</h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Activez-la pour récompenser les bons réflexes de vos équipes (points, saisons mensuelles, podium, badges, défis). Les données existantes seront prises en compte avec leurs dates d’origine.</p>
          {canSettings && <Link href="/settings/gamification" className="mt-4 inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">Activer dans les réglages</Link>}
        </div>
      )}

      {data?.enabled && !data.hub.enabled && <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-600 dark:text-slate-400">Les points d’expérience sont désactivés : les saisons et le podium ne sont pas disponibles.</p>}

      {live && view === 'saison' && data.hub.enabled && (
        <>
          {data.hub.leagueIncluded === false && (
            <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Les classements de la Cyber League (podium du mois, « Employé Cyber du Mois », classement, palmarès et équipes) sont inclus dans l’offre Pro. Vos collaborateurs gagnent déjà des XP, des niveaux et des badges, et relèvent des défis.{' '}
              {canSettings && <Link href="/settings/organization/subscription" className="font-semibold underline">Voir les offres</Link>}
            </p>
          )}
          {data.restrictedToGroups && (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">Résultats limités à vos groupes : {data.restrictedToGroups.join(', ') || 'aucun groupe'}. Les collaborateurs des autres groupes n’apparaissent pas ; chaque personne affichée garde son rang dans l’organisation.</p>
          )}
          <LeagueHub
            hub={data.hub}
            personal={data.personal}
            scope="app"
            audience="manager"
            onSeason={(key) => { setSeason(key); void gamificationApi.activity('LEADERBOARD_FILTER_CHANGED', { filter: key }); }}
            onParticipation={(optIn) => participation.mutate(optIn)}
            participationBusy={participation.isPending}
            badgesHref="/gamification?vue=badges"
            onBadgeView={(b) => void gamificationApi.activity('BADGE_VIEWED', { slug: b.slug })}
          />
        </>
      )}

      {live && view === 'badges' && <div className="lx-rise"><BadgeView /></div>}
      {live && view === 'pilotage' && <div className="lx-rise"><PilotageView /></div>}
    </div>
  );
}
