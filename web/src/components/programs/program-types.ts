// What GET /awareness-programs returns for each programme — shared by the list (ProgramsView), its rows and the activation dialog.
import type { ScheduleInput } from './program-schedule';

export type PendingProposal = {
  id: string;
  scenarioName: string | null;
  scenarioCategory: string | null;
  scenarioLearningObjectives: string[] | null;
  trainingTitle: string | null;
  difficulty: string | null;
  reasonCode: string | null;
  reason: string | null;
  recommendTraining: boolean;
  recommendRetest: boolean;
  audienceCount: number;
  targetCount: number;
};

export type Run = { id: string; status: string; scheduledAt: string; completedAt: string | null; campaignId: string | null };

export type Program = {
  id: string;
  name: string;
  kind?: 'SIMULATION' | 'TRAINING';
  status: ScheduleInput['status'];
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  frequency: ScheduleInput['frequency'];
  audienceType: 'ALL_EMPLOYEES' | 'GROUP' | 'SELECTION';
  startAt: string | null;
  timezone: string | null;
  runHour: number | null;
  groupName: string | null;
  audienceCount: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
  hasCampaignInFlight: boolean;
  lastRun: Run | null;
  pendingProposal: PendingProposal | null;
  nextRunIsRetestFollowUp: boolean;
};
