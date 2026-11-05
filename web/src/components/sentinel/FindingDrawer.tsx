"use client";

import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { dateTime, EVENT_LABEL, evidenceLines, SCOPE_LABEL, TREND_LABEL, type FindingDetail } from '../../lib/sentinel';
import { Drawer } from '../ui/Drawer';
import { FindingStateChip, LoadError, Loading, SeverityChip } from './ui';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h3><div className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">{children}</div></section>
);

/** Why this was reported, on what evidence, from which collection, what it cannot prove, and what to do. */
export function FindingDrawer({ findingId, onClose }: { findingId: string | null; onClose: () => void }) {
  const query = useQuery<FindingDetail>({ queryKey: ['sentinel', 'finding', findingId], queryFn: () => apiFetch(`/sentinel/findings/${findingId}`), enabled: Boolean(findingId) });
  const f = query.data;
  return (
    <Drawer open={Boolean(findingId)} onClose={onClose} title={f?.ruleName ?? 'Constat'} subtitle={f?.subjectLabel}>
      {query.isLoading && <Loading />}
      {query.isError && <LoadError error={query.error} onRetry={() => void query.refetch()} />}
      {f && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2"><SeverityChip severity={f.severity} /><FindingStateChip state={f.state} /><span className="text-xs text-slate-500 dark:text-slate-400">{TREND_LABEL[f.trend]} · {SCOPE_LABEL[f.subjectScope]}{f.environment && f.environment !== SCOPE_LABEL[f.subjectScope] ? ` · ${f.environment}` : ''}</span></div>
          {f.isDuplicate && <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">Le même risque est aussi visible sur l’autre source de cette identité confirmée : il n’est compté qu’une fois.</p>}
          {f.rule && <Section title="Ce qui a été détecté">{f.rule.description} {f.rule.rationale}</Section>}
          <Section title="Preuve">
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {evidenceLines(f.evidence).map((line) => <div key={line.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2 text-xs"><dt className="font-medium text-slate-500 dark:text-slate-400">{line.label}</dt><dd className="break-words text-slate-800 dark:text-slate-200">{line.value}</dd></div>)}
            </dl>
          </Section>
          {f.rule && <Section title="Limites de ce contrôle">{f.rule.limits}</Section>}
          <Section title="Données">
            <p>Contrôle <code className="text-xs">{f.ruleId}</code>, version {f.ruleVersion}. Collecte du {dateTime(f.collectedAt)}, dernière observation le {dateTime(f.lastObservedAt)}, première détection le {dateTime(f.firstDetectedAt)}.</p>
          </Section>
          {f.recommendation && (
            <Section title="Que faire">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{f.recommendation.title}</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5">{f.recommendation.steps.map((step) => <li key={step}>{step}</li>)}</ol>
              <Link href="/sentinel/recommendations" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Toutes les recommandations<ExternalLink size={12} aria-hidden /></Link>
            </Section>
          )}
          {f.identityId && <Link href={`/sentinel/identities/${f.identityId}`} className="inline-flex text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir ce compte</Link>}
          <Section title="Historique">
            <ul className="space-y-1">{f.events.map((e) => <li key={`${e.event}-${e.at}`} className="text-xs"><span className="font-semibold">{EVENT_LABEL[e.event] ?? e.event}</span> · {dateTime(e.at)}</li>)}</ul>
          </Section>
        </div>
      )}
    </Drawer>
  );
}
