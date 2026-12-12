import { AlertOctagon, AlertTriangle, CircleAlert, Info, Shield, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react';
import { tx } from './i18n';

export type RiskLevel = 'VERY_LOW' | 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';
export type DataState = 'NO_DATA' | 'LOW_CONFIDENCE' | 'MEASURED' | 'HIGH_CONFIDENCE';
export type RiskTrend = 'IMPROVING' | 'STABLE' | 'DETERIORATING' | 'INSUFFICIENT_DATA';
export type Momentum = 'IMPROVING_CONSISTENTLY' | 'DETERIORATING_RAPIDLY' | 'STABLE' | 'VOLATILE' | 'UNKNOWN';

export const RISK_LEVELS: RiskLevel[] = ['VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH'];

/** Colour is never the only carrier of meaning: every level also has an icon and a text label. */
export const LEVEL_META: Record<RiskLevel, { label: string; icon: LucideIcon; chip: string; bar: string; hex: string; band: string }> = {
  VERY_LOW: { label: 'Très faible', icon: ShieldCheck, chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30', bar: 'bg-emerald-500', hex: '#10b981', band: '#ecfdf5' },
  LOW: { label: 'Faible', icon: Shield, chip: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30', bar: 'bg-sky-500', hex: '#0ea5e9', band: '#f0f9ff' },
  MODERATE: { label: 'Modéré', icon: CircleAlert, chip: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30', bar: 'bg-amber-500', hex: '#f59e0b', band: '#fffbeb' },
  HIGH: { label: 'Élevé', icon: AlertTriangle, chip: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30', bar: 'bg-orange-500', hex: '#f97316', band: '#fff7ed' },
  VERY_HIGH: { label: 'Très élevé', icon: ShieldAlert, chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30', bar: 'bg-rose-500', hex: '#f43f5e', band: '#fff1f2' },
};

export const LEVEL_BOUNDS: Array<{ level: RiskLevel; from: number; to: number }> = [
  { level: 'VERY_LOW', from: 0, to: 19 },
  { level: 'LOW', from: 20, to: 39 },
  { level: 'MODERATE', from: 40, to: 59 },
  { level: 'HIGH', from: 60, to: 79 },
  { level: 'VERY_HIGH', from: 80, to: 100 },
];

export const TREND_META: Record<RiskTrend, { label: string; tone: 'good' | 'bad' | 'neutral' }> = {
  IMPROVING: { label: 'En amélioration', tone: 'good' },
  STABLE: { label: tx('Stable'), tone: 'neutral' },
  DETERIORATING: { label: 'À surveiller', tone: 'bad' },
  INSUFFICIENT_DATA: { label: 'Tendance non mesurable', tone: 'neutral' },
};

export const MOMENTUM_LABEL: Record<Momentum, string> = {
  IMPROVING_CONSISTENTLY: 'Baisse régulière du risque',
  DETERIORATING_RAPIDLY: 'Hausse rapide du risque',
  STABLE: 'Risque stable',
  VOLATILE: 'Risque irrégulier',
  UNKNOWN: 'Momentum non mesurable',
};

export const DATA_STATE_LABEL: Record<DataState, string> = {
  NO_DATA: 'Pas de données',
  LOW_CONFIDENCE: 'Confiance faible',
  MEASURED: 'Mesuré',
  HIGH_CONFIDENCE: 'Confiance élevée',
};

export function confidenceLabel(confidence: number | null | undefined): string {
  if (confidence === null || confidence === undefined) return '—';
  if (confidence >= 75) return 'Élevée';
  if (confidence >= 40) return 'Moyenne';
  return 'Faible';
}

export const RISK_PERIODS = [
  { key: '30d', label: '30 j' },
  { key: '90d', label: '90 j' },
  { key: '180d', label: '180 j' },
  { key: '1y', label: '1 an' },
] as const;
export type RiskPeriodKey = (typeof RISK_PERIODS)[number]['key'];

// ---- Maturity and the four behaviours (the reading shown to everybody; the risk index and its five levels stay in the individual detail) ----------------

/** Maturity = 100 − risk index. Solide from 75, À pratiquer from 50, À renforcer below: the same two thresholds for the headline, each behaviour and each person. */
export const MATURITY_THRESHOLDS = { solid: 75, practice: 50 } as const;
export type MasteryBand = 'SOLID' | 'PRACTICE' | 'REINFORCE' | 'NOT_MEASURED';
export type BehaviorKey = 'recognize' | 'credentials' | 'report' | 'learn';
export type Evolution = 'IMPROVING' | 'STEADY' | 'DECLINING' | 'INSUFFICIENT_DATA';
export type SupportNeed = 'PRIORITY' | 'ADVISED' | 'FOLLOW' | 'ON_TRACK' | 'NOT_MEASURED';

export const maturityBandOf = (maturity: number | null | undefined): MasteryBand => (maturity === null || maturity === undefined ? 'NOT_MEASURED' : maturity >= MATURITY_THRESHOLDS.solid ? 'SOLID' : maturity >= MATURITY_THRESHOLDS.practice ? 'PRACTICE' : 'REINFORCE');

/** A word AND an icon carry the band; the colour only supports them. No red: a band describes what to practise, it does not blame. */
export const BAND_META: Record<MasteryBand, { label: string; icon: LucideIcon; chip: string; bar: string; text: string; hex: string }> = {
  SOLID: { label: tx('Solide'), icon: ShieldCheck, chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30', bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300', hex: '#10b981' },
  PRACTICE: { label: tx('À pratiquer'), icon: Shield, chip: 'bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30', bar: 'bg-amber-400', text: 'text-amber-800 dark:text-amber-300', hex: '#f59e0b' },
  REINFORCE: { label: tx('À renforcer'), icon: CircleAlert, chip: 'bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30', bar: 'bg-orange-500', text: 'text-orange-800 dark:text-orange-300', hex: '#f97316' },
  NOT_MEASURED: { label: tx('Pas encore mesuré'), icon: Info, chip: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', bar: 'bg-slate-300', text: 'text-slate-500 dark:text-slate-400', hex: '#94a3b8' },
};

export const EVOLUTION_META: Record<Evolution, { label: string; tone: 'good' | 'bad' | 'neutral'; symbol: string }> = {
  IMPROVING: { label: tx('En progression'), tone: 'good', symbol: '↗' },
  STEADY: { label: 'Stable', tone: 'neutral', symbol: '→' },
  DECLINING: { label: tx('En recul'), tone: 'bad', symbol: '↘' },
  INSUFFICIENT_DATA: { label: tx('Pas encore comparable'), tone: 'neutral', symbol: '–' },
};

/** Vocabulary of accompaniment: a need of support is never a fault. Several levels, none of them a badge of shame. */
export const SUPPORT_META: Record<SupportNeed, { label: string; chip: string }> = {
  PRIORITY: { label: 'Accompagnement prioritaire', chip: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30' },
  ADVISED: { label: 'Accompagnement conseillé', chip: 'bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30' },
  FOLLOW: { label: 'À suivre', chip: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700' },
  ON_TRACK: { label: 'Sur la bonne voie', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30' },
  NOT_MEASURED: { label: 'Pas encore mesuré', chip: 'bg-slate-100 text-slate-500 ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700' },
};
export const SUPPORT_ORDER: SupportNeed[] = ['PRIORITY', 'ADVISED', 'FOLLOW', 'ON_TRACK', 'NOT_MEASURED'];

export type BehaviorCard = {
  key: BehaviorKey;
  label: string;
  definition: string;
  mastery: number | null;
  band: MasteryBand;
  bandLabel: string;
  evolution: Evolution;
  evolutionLabel: string;
  coverage: { measured: number | null; total: number; percent: number | null; belowThreshold: boolean };
  finding: string;
  action: { label: string; href: string } | null;
};

export type MaturityBlock = {
  value: number;
  band: MasteryBand;
  bandLabel: string;
  change: number | null;
  evolution: Evolution;
  evolutionLabel: string;
  reliability: { level: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE'; label: string };
};

export type CoverageBlock = {
  total: number;
  measured: number | null;
  percent: number | null;
  belowThreshold: boolean;
  behaviors: Array<{ key: BehaviorKey; label: string; measured: number | null }>;
  limits: string[];
};

export type EffectsBlock = { visible: boolean; cases: number; periodDays: number; averageChange: number | null; improved: number | null; method: string; limits: string };

export function levelOf(score: number | null | undefined): RiskLevel | null {
  if (score === null || score === undefined) return null;
  return LEVEL_BOUNDS.find((b) => score >= b.from && score <= b.to)?.level ?? 'VERY_HIGH';
}

export type Driver = { type: string; label: string; totalImpact?: number; impact?: number; employeesAffected?: number; evidenceCount?: number; direction: 'RISK_INCREASING' | 'RISK_REDUCING'; severity?: string };

export type Recommendation = {
  id?: string;
  ruleCode: string;
  scope?: string;
  title: string;
  description: string;
  reason: string;
  priority: number;
  action: { type: string; label: string; href: string };
  expectedOutcome: string;
};

export type EmployeeRow = {
  employeeId: string;
  name: string;
  email?: string;
  /** The risk index (0–100, lower is better) and its five levels: kept visible, with their polarity said, for people allowed to see individuals. */
  score: number | null;
  riskLevel: RiskLevel | null;
  riskLevelLabel: string | null;
  maturity: number | null;
  confidence: number;
  /** How far THIS reading can be trusted, from the model's own cut-offs (set by the server — never re-derived in the browser). NONE = never measured. */
  reliability: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
  dataState: DataState;
  trend: RiskTrend;
  evolution: Evolution;
  trendChange: number | null;
  trendWindowDays: number | null;
  momentum: Momentum;
  priority: number;
  support: { need: SupportNeed; label: string };
  workOn: { key: BehaviorKey; label: string; band: MasteryBand } | null;
  action: { label: string; href: string } | null;
  topFactor: { type: string; label: string } | null;
  lastAssessmentAt: string | null;
  nextAction: { title: string; label: string; href: string; ruleCode: string } | null;
};

/** One behaviour of ONE person, with what was observed (counts over 90 days — never a judgement). A behaviour not measured is not a weak one. */
export type ProfileBehavior = { key: BehaviorKey; label: string; definition: string; mastery: number | null; band: MasteryBand; bandLabel: string; finding: string; configDependent?: boolean };

/** The individual evaluation (`GET /risk/employees/:id`): each read of it is a nominative consultation, recorded in the audit log. */
export type EmployeeProfile = {
  state: DataState;
  employee: { id: string; name: string; email: string; groups: Array<{ id: string; name: string }> };
  model: { name: string };
  current: { score: number | null; maturity: number | null; evolution: Evolution; riskLevel: RiskLevel | null; confidence: number; reliability?: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE'; dataState: DataState; dataQuality: string; trend: string; trendChange: number | null; trendWindowDays: number | null; previousScore: number | null; momentum: Momentum; lastAssessmentAt: string | null; exposureCount: number } | null;
  history: Array<{ date: string; score: number | null; maturity: number | null; confidence?: number }>;
  support: { need: SupportNeed; label: string } | null;
  behaviors: ProfileBehavior[] | null;
  observations: string[];
  workOn: { key: BehaviorKey; label: string; band: MasteryBand } | null;
  suggestedActions: Array<{ code: string; label: string; href: string | null }>;
  riskDrivers: Driver[];
  /** Every factor the model weighed for this person, both directions (the server sends them all; the screen used to show only the top three of each). */
  allFactors?: Array<Driver & { periodDays?: number }>;
  positiveSignals: Array<Driver & { count?: number }>;
  recommendations: Recommendation[];
  combinations: Combination[];
  movements: ScoreMovement[];
  timeline: Array<{ at: string; kind: string; label: string; detail?: string }>;
  interventions: Array<{ id: string; status: string; startedAt: string; completedAt: string | null; outcome: { significance: string; beforeScore: number | null; afterScore: number | null; riskReduction: number | null; measurementWindowDays: number } | null }>;
};

export type GroupRow = {
  groupId: string;
  name: string;
  users: number;
  /** null = hidden (too few measured people, or deducible from other figures shown). */
  measured: number | null;
  suppressed: boolean;
  suppressedReason: 'TOO_FEW' | 'COMPLEMENT' | null;
  maturity: number | null;
  band: MasteryBand | null;
  score: number | null;
  riskLevel: RiskLevel | null;
  trend: RiskTrend;
  evolution: Evolution;
  confidence: number | null;
  clickRate: number | null;
  reportingRate: number | null;
  coverage: number | null;
  workOn: { key: BehaviorKey; label: string; band: MasteryBand } | null;
};

/** The maturity of each group that may be shown today, over a period (`/risk/groups/history`). Only a date and a maturity per point: no count, no name. */
export type GroupsHistory = {
  period: RiskPeriodKey;
  minGroupSize: number;
  from: string | null;
  to: string | null;
  groups: Array<{ groupId: string; points: Array<{ date: string; maturity: number }> }>;
};

export type Overview = {
  /** Set by the server for an organisation whose offer has the global score and its trend only (no `risk.detail`): every detail field is then absent. */
  lite?: boolean;
  learning?: import('./learning-types').LearningSummary;
  /** The organisation's confidentiality threshold (Paramètres → Human Risk) — quoted by the page, never a fixed 5. */
  minGroupSize?: number;
  state: DataState | 'SUPPRESSED';
  period: RiskPeriodKey;
  scope: 'ORGANIZATION' | 'GROUP';
  /** Set when the figures are the ones of one group (`/risk/groups/:id`): who it is about. */
  group?: { id: string; name: string };
  /** True when nothing collective may be shown: too few measured people, or a group deducible from other figures. */
  suppressed?: boolean;
  suppressedReason?: 'TOO_FEW' | 'COMPLEMENT' | null;
  individualAccess: boolean;
  model: { version: string; name: string };
  calculatedAt: string | null;
  calculatedOn?: string;
  /** The maturity headline (100 − risk index). */
  maturity: MaturityBlock | null;
  behaviors: BehaviorCard[] | null;
  coverage: CoverageBlock;
  /** The risk index, internal: kept for the detail views and the assistant. */
  hero: {
    score: number | null;
    riskLevel: RiskLevel | null;
    confidence: number;
    dataState: DataState;
    trend: RiskTrend;
    change30d: number | null;
    change90d: number | null;
    changeVsPeriod: number | null;
    previousScore: number | null;
    users: number;
    measured: number;
  } | null;
  series: Array<{ date: string; score: number | null; maturity: number | null; confidence: number }>;
  markers: Array<{ date: string; type: 'CAMPAIGN' | 'INTERVENTION'; label: string }>;
  recommendations: Recommendation[];
  priorityActions: Recommendation[];
  groups: GroupRow[];
  executiveSummary: string;
  /** What weighs on / protects the organisation's risk, already ranked by the server (absent from the reduced overview). */
  topRiskDrivers?: Driver[];
  positiveSignals?: Array<Driver & { count?: number }>;
  distribution?: { counts: Record<string, number>; percent: Record<string, number> };
};

export const formatShortDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—');

export const relativeDays = (iso: string | null | undefined) => {
  if (!iso) return 'Jamais';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Aujourd'hui";
  if (days === 1) return 'Hier';
  if (days < 30) return `Il y a ${days} j`;
  return `Il y a ${Math.floor(days / 30)} mois`;
};


// ---- Action Center, combinations -----------------------------------------------------------------------------------

export type PriorityBand = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export const PRIORITY_BANDS: PriorityBand[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/** Priority is carried by an icon AND a word, never by colour alone. */
export const PRIORITY_META: Record<PriorityBand, { label: string; icon: LucideIcon; chip: string; dot: string }> = {
  CRITICAL: { label: 'Critique', icon: AlertOctagon, chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30', dot: 'bg-rose-500' },
  HIGH: { label: 'Élevée', icon: AlertTriangle, chip: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30', dot: 'bg-orange-500' },
  MEDIUM: { label: 'Moyenne', icon: CircleAlert, chip: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30', dot: 'bg-amber-500' },
  LOW: { label: 'Faible', icon: Info, chip: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', dot: 'bg-slate-400' },
};

/** What kind of finding it is: a behaviour to strengthen, the measure itself, a fact from outside, or good news (set by the server). */
export type ActionNature = 'BEHAVIOR' | 'MEASURE' | 'EXTERNAL' | 'POSITIVE';

export const BEHAVIOR_LABEL: Record<BehaviorKey, string> = { recognize: 'Reconnaître les leurres', credentials: 'Protéger ses identifiants', report: 'Signaler les menaces', learn: 'Se former et progresser' };

export type ActionItem = {
  key: string;
  nature: ActionNature;
  source: 'RULE' | 'COMBINATION' | 'ORGANIZATION' | 'EXPOSURE';
  code: string;
  title: string;
  reason: string;
  action: { type: string; label: string; href: string };
  expectedOutcome: string;
  why: string;
  howToKnow: string;
  behavior: BehaviorKey | null;
  programHref: string | null;
  affected: number | null;
  affectedHidden: boolean;
  population: number;
  priority: { score: number; band: PriorityBand; factors: { severity: number; impact: number; confidence: number; reach: number } };
  recommendationId: string | null;
  createdAt: string | null;
  reviewHref: string | null;
};

export type SnoozedAction = { code: string; title: string; behavior: BehaviorKey | null; snoozedAt: string; snoozedUntil: string };
export type ResolvedAction = { title: string; closedAt: string; ruleCode: string; behavior: BehaviorKey | null };

export type ActionCenterData = {
  calculatedOn: string | null;
  /** The organisation's confidentiality threshold (Paramètres → Human Risk) — quoted by the page, never a fixed 5. */
  minGroupSize?: number;
  population: number;
  measured: number | null;
  bands: Record<PriorityBand, number>;
  items: ActionItem[];
  /** Set aside for 30 days by an administrator: neither active nor resolved. */
  snoozed: SnoozedAction[];
  resolved: ResolvedAction[];
  suppressed: boolean;
  /** The coverage of the measure: its own block, never part of the ranking of actions. */
  dataQuality: CoverageBlock;
  /** What was OBSERVED after past interventions — never extrapolated. */
  effects: EffectsBlock;
};

export type Combination = { code: string; title: string; severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; why: string };
export type ScoreMovement = { from: string; to: string; fromScore: number; toScore: number; delta: number; cause: 'EVENTS' | 'TIME_DECAY'; events: Array<{ at: string; kind: string; label: string; positive: boolean }> };

// ---- Mon Cyber Health (folded into "Mon espace" — see EmployeePortalPage's own health block — never a score) -----------------

export type HealthStage = 'NOT_ENOUGH_DATA' | 'EARLY' | 'CONSOLIDATE' | 'PROGRESSING' | 'SOLID';


// ---- Data-breach monitoring (exposure) ----------------------------------------------------------------------------------------

export type ExposureLevel = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export const EXPOSURE_ORDER: ExposureLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NONE'];
export const EXPOSURE_META: Record<ExposureLevel, { label: string; icon: LucideIcon; chip: string; bar: string }> = {
  CRITICAL: { label: 'Critique', icon: AlertOctagon, chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30', bar: 'bg-rose-500' },
  HIGH: { label: 'Élevée', icon: AlertTriangle, chip: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30', bar: 'bg-orange-500' },
  MEDIUM: { label: 'Modérée', icon: CircleAlert, chip: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30', bar: 'bg-amber-500' },
  LOW: { label: 'Faible', icon: Info, chip: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30', bar: 'bg-sky-500' },
  NONE: { label: 'Aucune fuite', icon: ShieldCheck, chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30', bar: 'bg-emerald-500' },
};

export type ExposureOverview = {
  enabled: boolean;
  /** The organisation's confidentiality threshold (Paramètres → Human Risk) — quoted by the page, never a fixed 5. */
  minGroupSize?: number;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  provider: string;
  individualAccess: boolean;
  progress: { eligible: number; checked: number; unavailable: number; pending: number } | null;
  levels: Record<ExposureLevel, number> | null;
  affected: number | null;
  affectedHidden: boolean;
  plainTextPasswords: number | null;
  lastCheckedAt: string | null;
};

export type ExposureEmployee = { employeeId: string; name: string; breaches: number; level: ExposureLevel; plainTextPasswords: number; services: string[]; checkedAt: string };
export type ExposureList = { items: ExposureEmployee[]; total: number; page: number; limit: number; /** The server limited the list to the reader's groups. */ limitedToGroups?: boolean };
