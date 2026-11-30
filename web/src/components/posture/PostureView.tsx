"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { sentinelReading, type PostureKey } from '../../lib/posture';
import { PostureControls } from './PostureControls';
import { PostureHero } from './PostureHero';
import { PostureDrivers, PostureEvolution } from './PostureEvolution';
import { PostureTraining } from './PostureTraining';
import { PosturePopulations } from './PosturePopulations';
import { PosturePriorities, PostureSentinel } from './PostureSignals';
import { PostureQuality } from './PostureQuality';
import { PeriodicReports } from '../reports/PeriodicReports';
import { usePostureData } from './use-posture-data';

/**
 * « Rapports » — the human-security posture of the whole organisation, in the order a decision is made: how it stands (one score, four modules), why, how it moved,
 * whether the awareness effort shows in behaviour, where the exposed populations are, what signals to watch, what to do first, and how far to trust all of it.
 * Every figure is the answer of its own module's endpoint; this page computes no score and mixes none (see lib/posture.ts for the reading rules).
 */
export function PostureView() {
  const t = useT();
  const [period, setPeriod] = useState<PostureKey>('90d');
  const [groupId, setGroupId] = useState<string | null>(null);
  const data = usePostureData(period, groupId);
  const { data: groupOptions = [] } = useQuery<Array<{ id: string; name: string }>>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });
  const groupName = groupOptions.find((g) => g.id === groupId)?.name;
  const sentinel = data.sentinel.data ? sentinelReading(data.sentinel.data) : null;

  return (
    <div className="space-y-8">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Rapports')}</h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">{t('La posture de sécurité humaine de votre organisation : où elle en est, pourquoi, comment elle évolue, si vos efforts de sensibilisation se voient, et quoi faire en premier. Simulation, Académie, Risque humain et Sentinel, lus ensemble sans être mélangés.')}</p>
      </header>

      <PostureControls period={period} onPeriod={setPeriod} groupId={groupId} onGroup={setGroupId} groups={groupOptions} busy={data.fetching} updatedAt={data.updatedAt || undefined} onRefresh={data.refetchAll}
        hasRisk={data.can.risk} hasSimulation={data.can.simulation} canReset={period !== '90d' || groupId !== null} onReset={() => { setPeriod('90d'); setGroupId(null); }} />

      <PostureHero period={period} groupName={groupName} risk={data.risk} simulation={data.simulation} academy={data.academy} sentinel={data.sentinel} />
      <PostureEvolution period={period} risk={data.risk} simulation={data.simulation} academy={data.academy} />
      <PostureDrivers risk={data.risk} />
      <PostureTraining academy={data.academy} impact={data.impact} risk={data.risk} simulation={data.simulation} actions={data.actions} />
      <PosturePopulations groups={data.groups} academy={data.academy} groupFiltered={groupId !== null} groupId={groupId} />
      <PostureSentinel source={data.sentinel} />
      <PosturePriorities actions={data.actions} simulation={data.simulation} sentinel={data.sentinel} groupFiltered={groupId !== null} />
      <PeriodicReports />
      <PostureQuality risk={data.risk.data ?? null} simulation={data.simulation.data ?? null} academy={data.academy.data ?? null} sentinel={sentinel} />
    </div>
  );
}
