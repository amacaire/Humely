import type { BehavioralSignal } from '../engine';

export interface RiskPeriod {
  from: Date;
  to: Date;
}

export interface SignalBatch {
  /** employeeId → normalised signals (employees with nothing simply have no entry). */
  byEmployee: Map<string, BehavioralSignal[]>;
  /** Malformed source rows that were dropped (surfaced in run logs, never thrown). */
  skipped: number;
}

/**
 * Extension point for future behavioural sources (Microsoft 365, e-mail security, SIEM…).
 * Batched by employee list on purpose: one query per chunk instead of one per employee.
 * Implementations MUST scope every query by organizationId.
 */
export interface RiskSignalProvider {
  readonly name: string;
  getSignals(organizationId: string, employeeIds: string[], period: RiskPeriod): Promise<SignalBatch>;
}
