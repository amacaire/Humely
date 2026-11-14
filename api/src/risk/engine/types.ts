// Pure domain types of the Human Risk Management engine. No framework / DB imports on purpose:
// everything under engine/ must stay unit-testable under Jest (which cannot load @nestjs ESM).

export type SignalCategory = 'PHISHING' | 'CREDENTIAL' | 'REPORTING' | 'TRAINING' | 'RETEST';

export type SignalType =
  | 'EXPOSED'
  | 'OPENED'
  | 'CLICKED'
  | 'LANDING_VISITED'
  | 'CREDENTIAL_INTERACTION'
  | 'REPORTED'
  | 'TRAINING_ASSIGNED'
  | 'TRAINING_COMPLETED'
  | 'QUIZ_COMPLETED'
  | 'RETEST_SUCCESS'
  | 'RETEST_FAILURE';

/** Only e-mail simulations exist as a data source today. A channel is added here the day a campaign type can actually produce its events. */
export type SimulationChannel = 'EMAIL';

export type RiskSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type RiskLevel = 'VERY_LOW' | 'LOW' | 'MODERATE' | 'HIGH' | 'VERY_HIGH';
export type DataState = 'NO_DATA' | 'LOW_CONFIDENCE' | 'MEASURED' | 'HIGH_CONFIDENCE';
export type DataQuality = 'LOW' | 'MEDIUM' | 'HIGH';
export type RiskTrend = 'IMPROVING' | 'STABLE' | 'DETERIORATING' | 'INSUFFICIENT_DATA';
export type Momentum = 'IMPROVING_CONSISTENTLY' | 'DETERIORATING_RAPIDLY' | 'STABLE' | 'VOLATILE' | 'UNKNOWN';

/** The measured dimensions of the model. `trainingEngagement` and `improvement` are shown together as one behaviour (see behaviors.ts). Attachments and
 * social engineering (QR, SMS, calls) were removed from HRM_V1: no campaign type could ever produce their events, so they were never measured. */
export const DIMENSION_KEYS = ['phishing', 'credential', 'reporting', 'trainingEngagement', 'improvement'] as const;
export type DimensionKey = (typeof DIMENSION_KEYS)[number];
export type DimensionScores = Record<DimensionKey, number | null>;

/** Row as read from campaign_events ⨝ campaign_recipients ⨝ campaigns ⨝ scenario_versions. */
export interface RawSimulationEvent {
  eventId: string;
  organizationId: string;
  employeeId: string;
  recipientId: string;
  campaignId: string;
  eventType: string;
  occurredAt: Date | string;
  scenarioId?: string | null;
  scenarioDifficulty?: string | null;
  hasLandingPage?: boolean;
  channel?: SimulationChannel;
  metadata?: unknown;
}

/** Row as read from training_assignments. */
export interface RawTrainingAssignment {
  id: string;
  organizationId: string;
  employeeId: string;
  campaignId?: string | null;
  status: string;
  score?: number | null;
  createdAt: Date | string;
  completedAt?: Date | string | null;
}

/** Normalised behavioural signal — the only thing the scoring functions ever look at. */
export interface BehavioralSignal {
  eventId: string;
  organizationId: string;
  employeeId: string;
  campaignId?: string;
  /** Groups the signals of one simulation exposure (= one campaign_recipients row). */
  exposureId?: string;
  /** Groups the signals of one training assignment. */
  assignmentId?: string;
  eventType: SignalType;
  category: SignalCategory;
  /** Signed base weight from the model config (positive = risk increasing). */
  weight: number;
  severity: RiskSeverity;
  /** 1 (very simple) … 5 (very hard). */
  difficulty?: number;
  occurredAt: Date;
  source: string;
  hasLandingPage?: boolean;
  channel?: SimulationChannel;
  scenarioId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface RiskFactor {
  type: string;
  category: SignalCategory | 'MODEL';
  /** Contribution in score points relative to the neutral prior (signed). */
  impact: number;
  direction: 'RISK_INCREASING' | 'RISK_REDUCING';
  severity: RiskSeverity;
  evidenceCount: number;
  periodDays: number;
}

export interface PositiveSignal {
  type: string;
  count: number;
  periodDays: number;
}

export interface RecentFeatures {
  exposures90: number;
  clicks90: number;
  credential90: number;
  reported90: number;
  trainingAssigned: number;
  trainingCompleted: number;
  pendingTrainings: number;
  retestSuccess: number;
  retestFailure: number;
  daysSinceLastExposure: number | null;
  daysSinceLastFailure: number | null;
  daysSinceLastTrainingCompleted: number | null;
  daysSinceLastRetestSuccess: number | null;
}

export interface CoreRiskResult {
  asOf: Date;
  version: string;
  dataState: DataState;
  dataQuality: DataQuality;
  /** null when NO_DATA — never 0 as a stand-in for "unknown". */
  score: number | null;
  riskLevel: RiskLevel | null;
  confidence: number;
  dimensions: DimensionScores;
  factors: RiskFactor[];
  positiveSignals: PositiveSignal[];
  exposureCount: number;
  lastExposureAt: Date | null;
  features: RecentFeatures;
}

export interface EmployeeRiskResult extends CoreRiskResult {
  employeeId: string;
  previousScore: number | null;
  trend: RiskTrend;
  trendChange: number | null;
  /** How many days ago `previousScore` was measured — the real window actually used (see
   * config.trend.shortLookbacksDays), never assumed to be the model's full lookbackDays. Null
   * exactly when trend is INSUFFICIENT_DATA: no comparison was actually made. */
  trendWindowDays: number | null;
  momentum: Momentum;
  priority: number;
  periodStart: Date;
  periodEnd: Date;
}

export interface RiskDriverAggregate {
  type: string;
  totalImpact: number;
  employeesAffected: number;
  evidenceCount: number;
  direction: 'RISK_INCREASING' | 'RISK_REDUCING';
}

export type RiskDistribution = Record<RiskLevel, number> & { unmeasured: number };

export interface AggregateRiskResult {
  totalEmployees: number;
  measuredEmployees: number;
  coverage: number;
  /** true → too few measured people to show anything without exposing individuals. */
  suppressed: boolean;
  score: number | null;
  riskLevel: RiskLevel | null;
  confidence: number;
  dataState: DataState;
  distribution: RiskDistribution;
  distributionPercent: Record<RiskLevel, number>;
  dimensions: DimensionScores;
  topRiskDrivers: RiskDriverAggregate[];
  positiveDrivers: RiskDriverAggregate[];
  rates: { clickRate90: number | null; reportRate90: number | null; credentialRate90: number | null; trainingCompletionRate: number | null };
}

export type RecommendationScope = 'ORGANIZATION' | 'GROUP' | 'EMPLOYEE';

export type RecommendationActionType = 'CREATE_TRAINING' | 'LAUNCH_CAMPAIGN' | 'SCHEDULE_ASSESSMENT' | 'REVIEW' | 'MAINTAIN';

export interface Recommendation {
  ruleCode: string;
  scope: RecommendationScope;
  title: string;
  description: string;
  reason: string;
  priority: number;
  action: { type: RecommendationActionType; label: string; href: string };
  expectedOutcome: string;
}
