"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useEntitlements } from '../../lib/entitlements';
import { moduleState, type AcademyPosture, type ModuleState, type PostureKey, type TrainingImpact } from '../../lib/posture';
import type { ActionCenterData, GroupRow, Overview as RiskOverview } from '../../lib/risk';
import type { Overview as SentinelOverview } from '../../lib/sentinel';
import type { ReportOverview } from '../../lib/report-overview';

/** A refusal (no right, not in the offer) is final: retrying it only delays the explanation. Anything else is retried twice. */
const retryUnlessRefused = (count: number, error: unknown) => !(error instanceof HttpError && error.status >= 400 && error.status < 500) && count < 2;

export type Source<T> = { state: ModuleState; data: T | undefined; retry: () => void; fetching: boolean };

/**
 * Every figure of the global page is the answer of ONE existing endpoint of its module — read in parallel, each with its own guard (the server decides what this
 * reader may see; the page only asks for what their role and offer include). A module that is refused or fails does not take the others down: the page says what
 * is missing. The period and the group are the same for every module that supports them; Sentinel is a state of today, and says so.
 */
export function usePostureData(period: PostureKey, groupId: string | null) {
  const { hasPermission } = useAuth();
  const { hasModule, hasFeature } = useEntitlements();
  const g = groupId ? `&groupId=${groupId}` : '';

  const can = {
    risk: hasPermission('risk.view') && hasModule('RISK'),
    riskDetail: hasPermission('risk.view') && hasModule('RISK') && hasFeature('risk.detail'),
    simulation: hasPermission('reports.view'),
    academy: hasPermission('training.view') && hasModule('TRAINING'),
    sentinel: hasPermission('sentinel.view') && hasModule('SENTINEL'),
  };

  const risk = useQuery<RiskOverview>({ queryKey: ['posture', 'risk', period, groupId], queryFn: () => apiFetch(`/risk/overview?period=${period}${g}`), enabled: can.risk, retry: retryUnlessRefused });
  const actions = useQuery<ActionCenterData>({ queryKey: ['posture', 'actions'], queryFn: () => apiFetch('/risk/action-center'), enabled: can.riskDetail && !groupId, retry: retryUnlessRefused });
  const groups = useQuery<GroupRow[]>({ queryKey: ['posture', 'risk-groups'], queryFn: () => apiFetch('/risk/groups'), enabled: can.riskDetail && !groupId, retry: retryUnlessRefused });
  const simulation = useQuery<ReportOverview>({ queryKey: ['posture', 'simulation', period, groupId], queryFn: () => apiFetch(`/reports/overview?period=${period}${g}`), enabled: can.simulation, retry: retryUnlessRefused });
  const academy = useQuery<AcademyPosture>({ queryKey: ['posture', 'academy', period, groupId], queryFn: () => apiFetch(`/training-reports/posture?period=${period}${g}`), enabled: can.academy, retry: retryUnlessRefused });
  const impact = useQuery<TrainingImpact>({ queryKey: ['posture', 'impact'], queryFn: () => apiFetch('/training-reports/impact'), enabled: can.academy && !groupId, retry: retryUnlessRefused });
  const sentinel = useQuery<SentinelOverview>({ queryKey: ['posture', 'sentinel'], queryFn: () => apiFetch('/sentinel/overview'), enabled: can.sentinel, retry: retryUnlessRefused });

  const source = <T,>(q: typeof risk | typeof actions | typeof groups | typeof simulation | typeof academy | typeof impact | typeof sentinel, allowed: boolean): Source<T> => ({
    state: moduleState(q, allowed), data: q.data as T | undefined, retry: () => void q.refetch(), fetching: q.isFetching,
  });

  return {
    can,
    risk: source<RiskOverview>(risk, can.risk),
    actions: source<ActionCenterData>(actions, can.riskDetail && !groupId),
    groups: source<GroupRow[]>(groups, can.riskDetail && !groupId),
    simulation: source<ReportOverview>(simulation, can.simulation),
    academy: source<AcademyPosture>(academy, can.academy),
    impact: source<TrainingImpact>(impact, can.academy && !groupId),
    sentinel: source<SentinelOverview>(sentinel, can.sentinel),
    refetchAll: () => { [risk, actions, groups, simulation, academy, impact, sentinel].forEach((q) => { if (q.fetchStatus !== 'idle' || q.isEnabled !== false) void q.refetch(); }); },
    fetching: [risk, actions, groups, simulation, academy, impact, sentinel].some((q) => q.isFetching),
    /** When the latest figures were loaded (the most recent answer of any module). */
    updatedAt: Math.max(0, ...[risk, actions, groups, simulation, academy, impact, sentinel].map((q) => q.dataUpdatedAt)),
  };
}
