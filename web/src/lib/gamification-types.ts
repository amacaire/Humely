import type { PublicBranding } from '../components/brand/OrgBrand';
// Mirrors the Cyber League API. Nothing here ever carries an id, an e-mail, a click/error count or a risk score.

export type Period = 'week' | 'month' | 'quarter' | 'all-time';
export type DisplayMode = 'NAMES' | 'INITIALS' | 'ANONYMOUS';

export const PERIOD_LABELS: Record<Period, string> = { week: 'Cette semaine', month: 'Ce mois-ci', quarter: 'Ce trimestre', 'all-time': 'Depuis le début' };

export type GamificationSettings = {
  enabled: boolean;
  xp: boolean;
  badges: boolean;
  challenges: boolean;
  streaks: boolean;
  leaderboard: boolean;
  leaderboardIndividual: boolean;
  leaderboardTeams: boolean;
  /** Monthly podium + "Employé Cyber du Mois" (top 3 only), separate from the full individual ranking. */
  recognition: boolean;
  /** The employee's "Mon Cyber Health" page (Human Risk side, no score shown). */
  cyberHealth: boolean;
  displayMode: DisplayMode;
  /** Managers' named view (off by default), always announced to employees — see api engine/types.ts. */
  managerNames: boolean;
  enabledAt?: string;
  /** Read-only, from the server: whether the plan includes the Cyber League rankings (Pro). Never saved. */
  leagueIncluded?: boolean;
};

export type BadgeTier = 'BASE' | 'BRONZE' | 'ARGENT' | 'OR' | 'PLATINE';

export type BadgeCard = {
  slug: string;
  name: string;
  description: string;
  hint: string;
  icon: string;
  category: string;
  categoryLabel: string;
  rarity: 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY';
  xpReward: number;
  unlocked: boolean;
  secret?: boolean;
  tiers: { tier: BadgeTier; label: string; threshold: number; earned: boolean }[];
  unlockedAt: string | null;
  progress: { value: number; target: number; percent: number } | null;
  unlockRate?: number | null;
};

/** One line of THE individual ranking — `value` is the season points of the month, the same as the podium and the hub. */
export type RankedRow = { rank: number; tied?: boolean; label: string; level: number; levelName: string; value: number; you: boolean; avatarUrl?: string | null };
export type LeaderboardView = {
  season: { key: string; label: string };
  mode: DisplayMode;
  rows: RankedRow[];
  me: RankedRow | null;
  total: number;
  disabled: null | 'GAMIFICATION_OFF' | 'LEADERBOARD_OFF' | 'INDIVIDUAL_OFF';
};
export type TeamRow = { rank: number; name: string; members: number; participation: number; reportRate: number | null; completion: number | null; score: number };
export type TeamsView = { period: Period; rows: TeamRow[]; hidden: number; minTeamSize: number; disabled: null | 'GAMIFICATION_OFF' | 'TEAMS_OFF' };

export type ChallengeView = { slug: string; title: string; description: string; kind: 'ONE_OFF' | 'WEEKLY' | 'PERSONAL'; xpReward: number; status: 'AVAILABLE' | 'ACTIVE' | 'COMPLETED' | 'ABANDONED'; progress: number; target: number; percent: number; complete: boolean };
export type NextAction = { kind: 'BADGE' | 'LEVEL' | 'START'; title: string; detail: string; reward: string | null; percent: number };

/** The personal side of the league (level, records, next objective, badges, challenges) — the same shape in the app and on the employee page. */
export type PersonalView = {
  settings: Omit<GamificationSettings, 'enabled' | 'enabledAt'>;
  totalXp: number;
  level: { level: number; name: string; icon: string; description: string };
  nextLevel: { level: number; name: string; remaining: number } | null;
  levelPercent: number;
  levels: { level: number; name: string; threshold: number }[];
  streak: { current: number; best: number } | null;
  personalBest: { bestWeek: string | null; bestXp: number; currentXp: number; isBest: boolean };
  progression: { current: number; previous: number; delta: number; percent: number | null };
  nextAction: NextAction;
  badges: BadgeCard[];
  recent: { label: string; xp: number; at: string }[];
  challenges: ChallengeView[];
  hasActivity: boolean;
};

export type SeasonRowView = {
  rank: number;
  tied: boolean;
  label: string;
  /** null in anonymous mode (the avatar then shows the level icon). */
  initials: string | null;
  /** Profile photo: only when the board shows names. */
  avatarUrl?: string | null;
  level: number;
  levelName: string;
  levelIcon: string;
  score: number;
  previousScore: number;
  previousRank: number | null;
  activeWeeks: number;
  extras?: { titles: number; badges: { slug: string; name: string; icon: string; rarity: string; tier: string }[] };
  you: boolean;
  delta: number;
  deltaPercent: number | null;
  /** Places gained (+) or lost (−) since the previous month; null when there was no previous rank. */
  rankChange: number | null;
};

export type ScoreBreakdown = { rawBase: number; base: number; reduced: number; varietyBonus: number; regularityBonus: number; multiplier: number; activeWeeks: number; families: string[] };

export type MePosition = {
  score: number;
  previousScore: number;
  delta: number;
  deltaPercent: number | null;
  bestPreviousScore: number;
  isRecord: boolean;
  rank: number | null;
  total: number;
  tied: boolean;
  /** 10 / 25 / 50 — never a lower band. */
  band: number | null;
  previousRank: number | null;
  onPodium: boolean;
  gapToNext: { points: number; toRank: number; label: string | null } | null;
  gapToPodium: { points: number; toRank: number } | null;
  breakdown: ScoreBreakdown;
  history: { key: string; label: string; score: number }[];
  titles: { key: string; label: string }[];
};

export type PalmaresEntry = { rank: number; score: number; level: number; levelName: string; levelIcon: string; you: boolean; label: string; initials: string | null; avatarUrl?: string | null };
export type PalmaresSeason = { key: string; label: string; participants: number; titleAwarded: boolean; podium: PalmaresEntry[]; rising: PalmaresEntry | null };
export type ScoringRule = { family: 'REFLEX' | 'LEARNING' | 'CHALLENGE'; label: string; points: string; note: string | null };
export type RuleSummary = { fullValueActions: number; reducedValueActions: number; varietyMaxPercent: number; regularityMaxPercent: number; regularityPerWeekPercent: number; maxMultiplier: number; titleMinScore: number; titleMinParticipants: number; risingMinScore: number };

export type SeasonHub =
  | { enabled: false }
  | {
      enabled: true;
      settings: { recognition: boolean; leaderboard: boolean; leaderboardIndividual: boolean; leaderboardTeams: boolean; displayMode: DisplayMode; managerNames?: boolean };
      /** Whether the plan includes the Cyber League rankings (Pro): without it, no podium nor ranking at all. */
      leagueIncluded?: boolean;
      season: { key: string; label: string; previousLabel: string; closed: boolean; current: boolean; daysLeft: number; start: string; end: string; available: { key: string; label: string }[] };
      participants: number;
      /** `outsideScope`: podium places held by someone outside a limited manager's groups (taken, not free). */
      podium: { visible: boolean; rows: SeasonRowView[]; titleAwarded: boolean; titleEligible: boolean; minParticipants: number; outsideScope?: number[] };
      rising: SeasonRowView | null;
      ranking: { visible: boolean; rows: SeasonRowView[]; total: number; me: SeasonRowView | null };
      collective: { participants: number; population: number; percent: number; target: number; reached: boolean } | null;
      me: MePosition | null;
      /** The viewer's own choice to take part in the rankings — null when there is no ranking or the viewer is not an employee. */
      participation?: { optedIn: boolean } | null;
      palmares: PalmaresSeason[];
      rules: ScoringRule[];
      ruleSummary: RuleSummary;
      /** Team challenges of the season shown: the viewer's own teams (employee) or every team of the manager's scope. */
      teamChallenges?: TeamChallengeView[];
    };

export type EnabledHub = Extract<SeasonHub, { enabled: true }>;

/** GET /gamification/league — the in-app hub. `personal` is set when the signed-in user is also an employee of the organisation. */
/** `restrictedToGroups`: the viewer's groups when their access is limited to some — every figure covers those people only. */
export type LeagueHubResponse = { enabled: false } | { enabled: true; hub: SeasonHub; personal: PersonalView | null; restrictedToGroups?: string[] | null };

export type LeagueView =
  | { enabled: false; firstName: string; branding?: PublicBranding }
  | ({ enabled: true; firstName: string; branding?: PublicBranding; leaderboard: { period: Period; individual: LeaderboardView; teams: TeamsView }; hub: SeasonHub } & PersonalView);

export type Overview =
  | { enabled: false; settings: GamificationSettings }
  | {
      enabled: true;
      settings: GamificationSettings;
      period: Period;
      /** The window the figures cover (`from` null: since the launch). */
      window?: { from: string | null; to: string };
      /** The previous period cut to the SAME elapsed time (« this month so far » against « last month at the same day »); null since the launch. */
      comparison?: {
        from: string; to: string; elapsedDays: number;
        participation: { value: number | null; participants: number; population: number };
        reportRate: { value: number | null; reports: number; exposed: number };
        trainingCompletion: { value: number | null; completed: number; assigned: number };
        xp: { total: number; growthPercent: number | null };
      } | null;
      restrictedToGroups?: string[] | null;
      /** The organisation's confidentiality threshold applied to these aggregates. */
      minGroupSize?: number;
      kpis: {
        participation: { value: number | null; participants: number; population: number };
        reportRate: { value: number | null; reports?: number; exposed?: number };
        trainingCompletion: { value: number | null; completed: number; assigned: number };
        xp: { total: number; previousTotal: number | null; growthPercent: number | null };
      };
      levelDistribution: { level: number; name: string; count: number }[] | null;
      badgesUnlocked: { slug: string; name: string; icon: string; count: number }[];
    };

export type BadgeCatalog = { enabled: boolean; totalActive: number; badges: BadgeCard[]; /** The "Employé Cyber du Mois" title: null when recognition is off. */ title: { holders: number; minParticipants: number; minScore: number } | null };
export type AdminChallenge = { slug: string; title: string; description: string; kind: string; xpReward: number; started: number; completed: number };
export type EmployeeProgress =
  | { enabled: false }
  | { enabled: true; titles: { key: string; label: string }[]; totalXp: number; level: { level: number; name: string }; nextLevel: { name: string; remaining: number } | null; percent: number; streak: { current: number; best: number } | null; badges: { slug: string; name: string; icon: string; rarity: string; tier: string; tierLabel: string; unlockedAt: string }[] };

export type EmployeeBadgeSummary = { level: { level: number; name: string }; totalXp: number; titles: number; badges: { slug: string; name: string; icon: string; rarity: string; tier: string; tierLabel: string }[] };
export type EmployeesBadges = { enabled: boolean; byEmployee: Record<string, EmployeeBadgeSummary> };

/** The reward block returned by the report / quiz / learning-complete endpoints. */
export type Reward = {
  xp: number;
  awards: { eventType: string; label: string; xp: number }[];
  totalXp: number;
  level: { level: number; name: string };
  levelUp: { from: { level: number; name: string }; to: { level: number; name: string } } | null;
  badges: { slug: string; name: string; icon: string; tier: BadgeTier; xpReward: number; rarity: string }[];
  challenges: { slug: string; title: string; xpReward: number }[];
};

// ---- Team challenges, impact, monthly recap, "conforme France" kit ----

export type TeamChallengeMetric = 'REPORT_RATE' | 'PARTICIPATION' | 'TRAINING_COMPLETION';
export type TeamChallengeView = {
  id: string; groupName: string; metric: TeamChallengeMetric; metricLabel: string; metricHelp: string; target: number; title: string;
  status: 'NO_DATA' | 'IN_PROGRESS' | 'REACHED' | 'MISSED'; value: number | null; percent: number;
};
export type TeamChallengesList = { enabled: boolean; season: { key: string; label: string; closed: boolean; current: boolean }; rows: TeamChallengeView[] };
export type EligibleTeams = { minSize: number; teams: { id: string; name: string; members: number }[] };

export type ImpactWindow = { from: string; to: string; sent: number; reported: number; reportRate: number | null; medianReportMinutes: number | null; clickRate: number | null; meanDifficulty: number | null; realReports: number };
export type LeagueImpact = {
  status: 'NO_LAUNCH_DATE' | 'TOO_EARLY' | 'NO_BEFORE_DATA' | 'INSUFFICIENT_DATA' | 'READY';
  launchAt: string | null;
  launchSource: 'CHOSEN' | 'ACTIVATION' | 'FIRST_POINTS' | null;
  windowDays: number;
  provisional: boolean;
  availableOn: string | null;
  before: ImpactWindow | null;
  after: ImpactWindow | null;
  delta: { reportRate: number | null; medianReportMinutes: number | null; clickRate: number | null; realReports: number | null } | null;
  comparableDifficulty: boolean | null;
  restricted: boolean;
  config: { observationDays: number; minSentPerWindow: number; maxWindowDays: number };
};

export type RecapStats = { seasonKey: string; total: number; sent: number; failed: number; pending: number; tracked: number; opened: number; clicked: number; firstSentAt: string | null };
export type RecapOverview = {
  months: { key: string; label: string; audience: { ACTIVE: number; ALL: number }; stats: RecapStats | null }[];
  unsubscribed: number;
  smtpConfigured: boolean;
  senderEmail: string | null;
};

export type NoticeSection = { heading: string; paragraphs: string[] };
export type Notice = { title: string; intro: string; sections: NoticeSection[]; disclaimer: string };
export type ComplianceItem = { key: string; status: 'OK' | 'TODO' | 'INFO'; owner: 'PRODUCT' | 'ORGANIZATION'; label: string; detail: string; reference: string | null };
export type ComplianceRecord = { employeesInformedAt?: string; cseInformedAt?: string; cseNotApplicable?: boolean };
export type ComplianceKit = { applicable: boolean; country: string; record: ComplianceRecord; checklist: ComplianceItem[]; notices: { employees: Notice; cse: Notice } };
