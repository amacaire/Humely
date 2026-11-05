import { AlertOctagon, AlertTriangle, CircleAlert, Info, Shield, ShieldAlert, ShieldCheck, type LucideIcon } from 'lucide-react';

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
  STABLE: { label: 'Stable', tone: 'neutral' },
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
  score: number | null;
  riskLevel: RiskLevel | null;
  confidence: number;
  dataState: DataState;
  trend: RiskTrend;
  trendChange: number | null;
  trendWindowDays: number | null;
  momentum: Momentum;
  priority: number;
  topFactor: { type: string; label: string } | null;
  lastAssessmentAt: string | null;
  nextAction: { title: string; label: string; href: string; ruleCode: string } | null;
};

export type GroupRow = {
  groupId: string;
  name: string;
  users: number;
  measured: number;
  suppressed: boolean;
  score: number | null;
  riskLevel: RiskLevel | null;
  trend: RiskTrend;
  confidence: number | null;
  clickRate: number | null;
  reportingRate: number | null;
  coverage: number;
};

export type Overview = {
  learning?: import('./learning-types').LearningSummary;
  /** The organisation's confidentiality threshold (Paramètres → Human Risk) — quoted by the page, never a fixed 5. */
  minGroupSize?: number;
  state: DataState;
  period: RiskPeriodKey;
  scope: 'ORGANIZATION' | 'GROUP';
  suppressed?: boolean;
  individualAccess: boolean;
  model: { version: string; name: string };
  calculatedAt: string | null;
  calculatedOn?: string;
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
  kpis: {
    humanRisk: { value: number | null; delta: number | null };
    phishing: { value: number | null; delta: number | null };
    reportingRate: { value: number | null; delta: number | null };
    trainingEffectiveness: { averageReduction: number | null; measured: number; improved: number } | null;
    coverage: { value: number; delta: number | null };
  } | null;
  series: Array<{ date: string; score: number | null; confidence: number }>;
  markers: Array<{ date: string; type: 'CAMPAIGN' | 'INTERVENTION'; label: string }>;
  distribution: { counts: Record<RiskLevel | 'unmeasured', number>; percent: Record<RiskLevel, number> } | null;
  dimensions: Array<{ key: string; label: string; value: number | null; configDependent?: boolean }> | null;
  topRiskDrivers: Driver[];
  positiveSignals: Driver[];
  recommendations: Recommendation[];
  priorityActions: Recommendation[];
  groups: GroupRow[];
  attentionEmployees: EmployeeRow[] | null;
  executiveSummary: string;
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


// ---- Action Center, combinations, What-if -----------------------------------------------------------------------------------

export type PriorityBand = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export const PRIORITY_BANDS: PriorityBand[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/** Priority is carried by an icon AND a word, never by colour alone. */
export const PRIORITY_META: Record<PriorityBand, { label: string; icon: LucideIcon; chip: string; dot: string }> = {
  CRITICAL: { label: 'Critique', icon: AlertOctagon, chip: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30', dot: 'bg-rose-500' },
  HIGH: { label: 'Élevée', icon: AlertTriangle, chip: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30', dot: 'bg-orange-500' },
  MEDIUM: { label: 'Moyenne', icon: CircleAlert, chip: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30', dot: 'bg-amber-500' },
  LOW: { label: 'Faible', icon: Info, chip: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700', dot: 'bg-slate-400' },
};

export type ActionItem = {
  key: string;
  source: 'RULE' | 'COMBINATION' | 'ORGANIZATION' | 'EXPOSURE';
  code: string;
  title: string;
  reason: string;
  action: { type: string; label: string; href: string };
  expectedOutcome: string;
  affected: number | null;
  affectedHidden: boolean;
  population: number;
  priority: { score: number; band: PriorityBand; factors: { severity: number; impact: number; confidence: number; reach: number } };
  recommendationId: string | null;
  createdAt: string | null;
  reviewHref: string | null;
};

export type ActionCenterData = {
  calculatedOn: string | null;
  /** The organisation's confidentiality threshold (Paramètres → Human Risk) — quoted by the page, never a fixed 5. */
  minGroupSize?: number;
  population: number;
  measured: number;
  bands: Record<PriorityBand, number>;
  items: ActionItem[];
  resolved: Array<{ title: string; closedAt: string; ruleCode: string }>;
};

export type SimulatorOptions = {
  calculatedOn: string | null;
  measuredPeople: number;
  pendingTrainingPeople: number;
  priorityPeople: number;
  maxPeople: number;
  measuredEffect: { interventions: number; averageReduction: number | null; required: number; sufficient: boolean };
};

export type SimulationResult = {
  before: number | null;
  after: number | null;
  change: number | null;
  confidence: number;
  dataState: DataState;
  parts: { completePendingTrainings: number | null; trainPriorityPeople: number | null };
  scenarios: Array<{ key: string; requested: boolean; people: number; applied: boolean; note: string }>;
  disclaimer: string;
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
export type ExposureList = { items: ExposureEmployee[]; total: number; page: number; limit: number };
