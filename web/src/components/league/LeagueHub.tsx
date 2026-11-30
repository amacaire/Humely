"use client";

import { Eye } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { BadgeCard as Badge, EnabledHub, PersonalView } from '../../lib/gamification-types';
import { BadgeGrid } from '../gamification/BadgeGrid';
import { LevelCard } from '../gamification/LevelCard';
import { ChallengeCard } from '../gamification/MissionCard';
import { BadgeStrip } from './BadgeStrip';
import { SURFACE } from './league-ui';
import { MonthPodium } from './MonthPodium';
import { MyPosition } from './MyPosition';
import { NextObjectives } from './NextObjectives';
import { ParticipationCard } from './ParticipationCard';
import { Palmares } from './Palmares';
import { palmaresSeasons } from '../../lib/league-season';
import { ProgressPanel } from './ProgressPanel';
import { RisingCard } from './RisingCard';
import { RulesEntry, RulesPanel } from './RulesPanel';
import { SeasonHero } from './SeasonHero';
import { SeasonRanking } from './SeasonRanking';
import { TeamChallenges } from './TeamChallenges';
import { TitleCard } from './TitleCard';

type Props = {
  hub: EnabledHub;
  personal: PersonalView | null;
  /** Where the visitor is: the rank they last saw is remembered per scope, in their browser only. */
  scope: string;
  onSeason: (key: string) => void;
  /** Buttons shown in the banner (settings…). */
  actions?: ReactNode;
  onStartChallenge?: (slug: string) => void;
  startingChallenge?: boolean;
  onBadgeView?: (badge: Badge) => void;
  /** Where the whole badge catalogue lives: with it the page shows a short strip; without it (the employee's page) the badges are listed in full. */
  badgesHref?: string;
  /** Rendered last, after the rules. */
  children?: ReactNode;
  /** Joining / leaving the rankings: shown when the viewer is an employee and the organisation shows a podium or a ranking. */
  onParticipation?: (optIn: boolean) => void;
  participationBusy?: boolean;
  /** Who is looking: an employee (their personal page) or a manager in the app — only the explanatory copy differs. */
  audience?: 'employee' | 'manager';
};

/**
 * The season, in the order a person asks themselves the questions: which season and how is the collective goal → who is on the podium → where am I → how did I get there →
 * what do I do next → what can I win → who else is playing → what did past months look like → how does it work. The same component serves the in-app page and the
 * employee's personal page: only the data differs.
 */
export function LeagueHub({ hub, personal, scope, onSeason, actions, onStartChallenge, startingChallenge, onBadgeView, badgesHref, children, onParticipation, participationBusy, audience = 'employee' }: Props) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const me = hub.me;
  const podiumShown = hub.podium.visible;
  // A manager looking at a season nobody has entered yet gets one line instead of empty boxes.
  const nothingRanked = hub.ranking.rows.length === 0 && !hub.rising && !hub.palmares.some((season) => season.podium.length > 0);
  const collapseEmpty = audience === 'manager' && nothingRanked;
  const noDistinctionYet = !hub.rising && palmaresSeasons(hub.palmares).length === 0;
  const challenges = personal?.settings.challenges ? personal.challenges : [];
  return (
    <div className="space-y-8">
      <SeasonHero hub={hub} onSeason={onSeason} actions={actions} onRules={() => setRulesOpen(true)} />

      {hub.participation && onParticipation && <ParticipationCard optedIn={hub.participation.optedIn} busy={participationBusy} onChange={onParticipation} managerNames={hub.settings.managerNames === true} />}

      {(podiumShown || (me && personal)) && (
        <div className="grid gap-6 lg:grid-cols-12">
          {podiumShown && <div className={`order-2 lg:order-1 ${me && personal ? 'lg:col-span-8' : 'lg:col-span-12'}`}><MonthPodium hub={hub} audience={audience} /></div>}
          {me && personal && <div className={`order-1 lg:order-2 ${podiumShown ? 'lg:col-span-4' : 'lg:col-span-12'}`}><MyPosition me={me} hub={hub} scope={scope} /></div>}
        </div>
      )}

      {!personal && (
        <p className="flex items-start gap-2 text-xs leading-5 text-slate-600 dark:text-slate-400"><Eye size={14} aria-hidden className="mt-0.5 shrink-0" /><span>{hub.settings.managerNames ? 'Vue gestionnaire : vous voyez le nom des participants (réglage activé, vos collaborateurs en sont informés).' : 'Vue gestionnaire : vous voyez le classement exactement comme vos collaborateurs, sans leurs noms.'} Votre propre position s’affiche ici si votre adresse e-mail est aussi celle d’un collaborateur.</span></p>
      )}

      {personal && me && (
        <>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-5">
              <LevelCard name={personal.level.name} level={personal.level.level} icon={personal.level.icon} description={personal.level.description} totalXp={personal.totalXp} percent={personal.levelPercent} nextLevel={personal.nextLevel} streak={personal.streak} />
              {personal.recent.length > 0 && (
                <section aria-labelledby="league-recent" className={`${SURFACE} p-5`}>
                  <h2 id="league-recent" className="text-sm font-bold text-slate-900 dark:text-slate-100">Derniers points gagnés</h2>
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {personal.recent.slice(0, 5).map((r, i) => <li key={`${r.at}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="text-slate-700 dark:text-slate-300">{r.label}</span><span className="font-bold tabular-nums text-violet-700 dark:text-violet-300">+{r.xp} XP</span></li>)}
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
          <h2 id="league-challenges" className="mb-4 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Défis</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{challenges.map((c) => <ChallengeCard key={c.slug} challenge={c} starting={startingChallenge} onStart={onStartChallenge} />)}</div>
        </section>
      )}

      {personal?.settings.badges && (
        <section aria-labelledby="league-badges" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="league-badges" className="text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Badges et titres</h2>
            {badgesHref && <Link href={badgesHref} className="text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir tout le catalogue</Link>}
          </div>
          {hub.settings.recognition && <TitleCard wins={me?.titles} minParticipants={hub.ruleSummary.titleMinParticipants} minScore={hub.ruleSummary.titleMinScore} />}
          {badgesHref ? <BadgeStrip badges={personal.badges} onView={onBadgeView} /> : <BadgeGrid badges={personal.badges} onView={onBadgeView} initialCount={8} />}
        </section>
      )}

      {podiumShown && (noDistinctionYet ? (
        <section aria-label="Distinctions à venir" className={`${SURFACE} grid gap-6 p-5 sm:p-6 md:grid-cols-2`}>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">Plus belle progression</p>
            <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">Pas encore décernée : elle revient à la personne qui gagne le plus de points par rapport à {hub.season.previousLabel}, hors podium, avec au moins {hub.ruleSummary.risingMinScore} points chaque mois.</p>
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4F39F6] dark:text-[#a5a0ff]">Palmarès</p>
            <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">Le premier palmarès sera publié à la clôture de {hub.season.label}. Les podiums des mois passés resteront consultables ici.</p>
          </div>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-5"><RisingCard hub={hub} /></div>
          <div className="lg:col-span-7"><Palmares hub={hub} /></div>
        </div>
      ))}

      {!collapseEmpty && hub.ranking.visible && <SeasonRanking hub={hub} />}

      <RulesEntry onOpen={() => setRulesOpen(true)} />
      {rulesOpen && <RulesPanel hub={hub} open onClose={() => setRulesOpen(false)} />}
      {children}
    </div>
  );
}
