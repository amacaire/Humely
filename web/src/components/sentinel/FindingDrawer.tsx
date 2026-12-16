"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { CONFIDENCE_META, dateTime, errorMessage, EVENT_LABEL, evidenceLines, SCOPE_LABEL, TREND_LABEL, type FindingDetail } from '../../lib/sentinel';
import { buttonClass, inputClass, primaryButtonClass } from './ui';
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
          <div className="flex flex-wrap items-center gap-2"><SeverityChip severity={f.severity} /><FindingStateChip state={f.state} />{f.confidence && <span title={CONFIDENCE_META[f.confidence].help} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${CONFIDENCE_META[f.confidence].chip}`}>{CONFIDENCE_META[f.confidence].label}</span>}<span className="text-xs text-slate-500 dark:text-slate-400">{TREND_LABEL[f.trend]} · {SCOPE_LABEL[f.subjectScope]}{f.environment && f.environment !== SCOPE_LABEL[f.subjectScope] ? ` · ${f.environment}` : ''}</span></div>
          {f.isDuplicate && <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">Le même risque est aussi visible sur l’autre source de cette identité confirmée : il n’est compté qu’une fois.</p>}
          {f.rule && <Section title="Ce qui a été détecté">{f.rule.description} {f.rule.rationale}</Section>}
          <Section title="Preuve">
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {evidenceLines(f.evidence).map((line) => <div key={line.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2 text-xs"><dt className="font-medium text-slate-500 dark:text-slate-400">{line.label}</dt><dd className="break-words text-slate-800 dark:text-slate-200">{line.value}</dd></div>)}
            </dl>
          </Section>
          {f.rule && <Section title="Limites de ce contrôle">{f.rule.limits}</Section>}
          <ExceptionSection finding={f} />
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

/**
 * P2-9: a documented exception (emergency access account, accepted risk). Dated, justified, attributed, limited to a year: while it runs, the finding stays
 * here but no longer counts in the indicators, the posture or the recommendations. Only `sentinel.admin` may set or remove one.
 */
function ExceptionSection({ finding }: { finding: FindingDetail }) {
  const { hasPermission } = useAuth();
  const client = useQueryClient();
  const canManage = hasPermission('sentinel.admin');
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const [error, setError] = useState<string | null>(null);
  const done = () => { setEditing(false); setError(null); void client.invalidateQueries({ queryKey: ['sentinel'] }); };
  const onError = (cause: unknown) => setError(cause instanceof Error ? cause.message : errorMessage('UNKNOWN'));
  const save = useMutation({ mutationFn: () => apiFetch(`/sentinel/findings/${finding.id}/exception`, { method: 'PUT', body: JSON.stringify({ reason: reason.trim(), until: new Date(`${until}T23:59:59`).toISOString() }) }), onSuccess: done, onError });
  const remove = useMutation({ mutationFn: () => apiFetch(`/sentinel/findings/${finding.id}/exception`, { method: 'DELETE' }), onSuccess: done, onError });
  const exception = finding.exception;
  if (!exception && !canManage) return null;
  return (
    <Section title="Exception">
      {exception ? (
        <div className={`rounded-xl p-3 text-xs ${exception.active ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
          <p className="font-semibold">{exception.active ? `Exception documentée jusqu’au ${dateTime(exception.until)} : ce constat n’est pas compté.` : `Exception échue le ${dateTime(exception.until)} : ce constat est de nouveau compté.`}</p>
          <p className="mt-1">« {exception.reason} »</p>
          <p className="mt-1 opacity-80">Par {exception.by}, le {dateTime(exception.at)}.</p>
          {canManage && <button type="button" disabled={remove.isPending} onClick={() => remove.mutate()} className={`${buttonClass} mt-2`}>Retirer l’exception</button>}
        </div>
      ) : !editing ? (
        <button type="button" onClick={() => setEditing(true)} className={buttonClass}>Documenter une exception</button>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pour un compte de secours ou un risque accepté en connaissance de cause. Le constat reste visible et suivi ; il ne compte plus jusqu’à la date choisie (un an au plus).</p>
          <label className="block text-xs font-medium">Justification<textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className={`${inputClass.replace('h-10', 'h-auto py-2')} mt-1`} placeholder="Compte de secours documenté dans la procédure d’urgence, mot de passe au coffre." /></label>
          <label className="block text-xs font-medium">Jusqu’au<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className={`${inputClass} mt-1`} /></label>
          {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="flex gap-2"><button type="button" disabled={reason.trim().length < 10 || !until || save.isPending} onClick={() => save.mutate()} className={primaryButtonClass}>Enregistrer l’exception</button><button type="button" onClick={() => setEditing(false)} className={buttonClass}>Annuler</button></div>
        </div>
      )}
    </Section>
  );
}
