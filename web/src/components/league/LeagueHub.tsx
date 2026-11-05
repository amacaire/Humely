"use client";

import { Eye, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { BadgeCard as Badge, EnabledHub, PersonalView } from '../../lib/gamification-types';
import { BadgeGrid } from '../gamification/BadgeGrid';
import { LevelCard } from '../gamification/LevelCard';
import { ChallengeCard } from '../gamification/MissionCard';
import { HowItWorks } from './HowItWorks';
import { MonthPodium } from './MonthPodium';
import { MyPosition } from './MyPosition';
import { NextObjectives } from './NextObjectives';
import { ParticipationCard } from './ParticipationCard';
import { Palmares } from './Palmares';
import { ProgressPanel } from './ProgressPanel';
import { RisingCard } from './RisingCard';
import { SeasonHeader } from './SeasonHeader';
import { SeasonRanking } from './SeasonRanking';
import { TeamChallenges } from './TeamChallenges';
import { TitleCard } from './TitleCard';

type Props = {
  hub: EnabledHub;
  personal: PersonalView | null;
  /** Where the visitor is: the rank they last saw is remembered per scope, in their browser only. */
  scope: string;
  onSeason: (key: string) => void;
  /** Buttons shown in the banner (badges catalogue, settings…). */
  actions?: ReactNode;
  onStartChallenge?: (slug: string) => void;
  startingChallenge?: boolean;
  onBadgeView?: (badge: Badge) => void;
  badgesHref?: string;
  /** Rendered last, after the rules (the managers' monitoring section). */
  children?: ReactNode;
  /** Joining / leaving the rankings: shown when the viewer is an employee and the organisation shows a podium or a ranking. */
  onParticipation?: (optIn: boolean) => void;
  participationBusy?: boolean;
  /** Who is looking: an employee (their personal page) or a manager in the app — only the explanatory copy differs. */
  audience?: 'employee' | 'manager';
};

/**
 * The Cyber League page, in the order a person asks themselves the questions: which season → who is on the podium →
 * where am I → how did I get there → what do I do next → what can I win → who else is playing → what did past months look like.
 * The same component serves the in-app page and the employee's personal page: only the data differs.
 */
export function LeagueHub({ hub, personal, scope, onSeason, actions, onStartChallenge, startingChallenge, onBadgeView, badgesHref, children, onParticipation, participationBusy, audience = 'employee' }: Props) {
  const me = hub.me;
  const podiumShown = hub.podium.visible;
  // A manager looking at a season nobody has entered yet gets one line instead of three empty boxes.
  const nothingRanked = hub.ranking.rows.length === 0 && !hub.rising && !hub.palmares.some((season) => season.podium.length > 0);
  const collapseEmpty = audience === 'manager' && nothingRanked;
  const challenges = personal?.settings.challenges ? personal.challenges : [];
  return (
    <div className="space-y-6">
      <SeasonHeader hub={hub} onSeason={onSeason} actions={actions} />

      {hub.participation && onParticipation && <ParticipationCard optedIn={hub.participation.optedIn} busy={participationBusy} onChange={onParticipation} managerNames={hub.settings.managerNames === true} />}

      {(podiumShown || (me && personal)) && (
        <div className="grid gap-5 lg:grid-cols-12">
          {podiumShown && <div className={`order-2 lg:order-1 ${me && personal ? 'lg:col-span-8' : 'lg:col-span-12'}`}><MonthPodium hub={hub} audience={audience} /></div>}
          {me && personal && <div className={`order-1 lg:order-2 ${podiumShown ? 'lg:col-span-4' : 'lg:col-span-12'}`}><MyPosition me={me} hub={hub} scope={scope} /></div>}
        </div>
      )}

      {!personal && (
        <p className="flex items-start gap-2 text-xs leading-5 text-slate-500 dark:text-slate-400"><Eye size={14} aria-hidden className="mt-0.5 shrink-0" /><span>{hub.settings.managerNames ? 'Vue gestionnaire : vous voyez le nom des participants (réglage activé, vos collaborateurs en sont informés).' : 'Vue gestionnaire : vous voyez le classement exactement comme vos collaborateurs, sans leurs noms.'} Votre propre position s’affiche ici si votre adresse e-mail est aussi celle d’un collaborateur.</span></p>
      )}

      {personal && me && (
        <>
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-5">
              <LevelCard name={personal.level.name} level={personal.level.level} icon={personal.level.icon} description={personal.level.description} totalXp={personal.totalXp} percent={personal.levelPercent} nextLevel={personal.nextLevel} streak={personal.streak} />
              {personal.recent.length > 0 && (
                <section aria-labelledby="league-recent" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <h2 id="league-recent" className="text-sm font-bold text-slate-900 dark:text-slate-100">Derniers points gagnés</h2>
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {personal.recent.slice(0, 5).map((r, i) => <li key={`${r.at}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="text-slate-700 dark:text-slate-300">{r.label}</span><span className="font-bold tabular-nums text-violet-700">+{r.xp} XP</span></li>)}
                  </ul>
                </section>
              )}
            </div>
            <div className="lg:col-span-7"><ProgressPanel me={me} hub={hub} /></div>
          </div>
          <NextObjectives personal={personal} hub={hub} />
        </>
      )}

      <TeamChallenges rows={hub.teamChallenges ?? []} />

      {challenges.length > 0 && (
        <section aria-labelledby="league-challenges">
          <h2 id="league-challenges" className="mb-3 text-lg font-bold text-slate-950 dark:text-slate-100">Défis</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{challenges.map((c) => <ChallengeCard key={c.slug} challenge={c} starting={startingChallenge} onStart={onStartChallenge} />)}</div>
        </section>
      )}

      {personal?.settings.badges && (
        <section aria-labelledby="league-badges" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="league-badges" className="text-lg font-bold text-slate-950 dark:text-slate-100">Badges et titres</h2>
            {badgesHref && <Link href={badgesHref} className="text-xs font-semibold text-violet-700 hover:underline">Voir tout le catalogue</Link>}
          </div>
          {hub.settings.recognition && <TitleCard wins={me?.titles} minParticipants={hub.ruleSummary.titleMinParticipants} minScore={hub.ruleSummary.titleMinScore} />}
          <BadgeGrid badges={personal.badges} onView={onBadgeView} initialCount={8} />
        </section>
      )}

      {collapseEmpty && (hub.ranking.visible || podiumShown) && (
        <section aria-labelledby="league-empty" className="flex items-start gap-3 rounded-3xl border border-dashed border-slate-300 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <Users size={20} aria-hidden className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />
          <div>
            <h2 id="league-empty" className="text-sm font-bold text-slate-900 dark:text-slate-100">Classement de {hub.season.label} : personne pour l’instant</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">{podiumShown ? 'Le classement complet, la plus belle progression et le palmarès des mois clôturés apparaîtront ici' : 'Le classement complet apparaîtra ici'} avec les personnes qui participent au classement. {podiumShown ? `La plus belle progression récompense, hors podium, le plus fort gain de points par rapport à ${hub.season.previousLabel}.` : ''}</p>
          </div>
        </section>
      )}

      {!collapseEmpty && (hub.ranking.visible || podiumShown) && (
        <div className="grid gap-5 lg:grid-cols-12">
          {hub.ranking.visible && <div className={podiumShown ? 'lg:col-span-7' : 'lg:col-span-12'}><SeasonRanking hub={hub} /></div>}
          {podiumShown && (
            <div className={`space-y-5 ${hub.ranking.visible ? 'lg:col-span-5' : 'lg:col-span-12 lg:grid lg:grid-cols-2 lg:gap-5 lg:space-y-0'}`}>
              <RisingCard hub={hub} />
              <Palmares hub={hub} />
            </div>
          )}
        </div>
      )}

      <HowItWorks hub={hub} />
      {children}
    </div>
  );
}
