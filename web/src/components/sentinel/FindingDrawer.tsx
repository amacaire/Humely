"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ArrowRight, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { CONFIDENCE_META, dateTime, errorMessage, evidenceLines, SCOPE_LABEL, TREND_LABEL, type FindingDetail } from '../../lib/sentinel';
import { controlFor, standing, timeline, type ControlResultRow } from '../../lib/sentinel-findings';
import { buttonClass, inputClass, primaryButtonClass } from './ui';
import { Drawer } from '../ui/Drawer';
import { FindingStateChip, LoadError, Loading, SeverityChip } from './ui';

const Section = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <section>
    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h3>
    {hint && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
    <div className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">{children}</div>
  </section>
);

const STANDING_TONE = {
  neutral: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
  warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
};

/**
 * Why this was reported, on what evidence, from which collection, where it stands since the last analysis, what it cannot prove, and what to do.
 * What was read in the directory (the proof) is set apart from what Humely explains about the control: the two never mix.
 */
export function FindingDrawer({ findingId, onClose }: { findingId: string | null; onClose: () => void }) {
  const query = useQuery<FindingDetail>({ queryKey: ['sentinel', 'finding', findingId], queryFn: () => apiFetch(`/sentinel/findings/${findingId}`), enabled: Boolean(findingId), retry: (count, error) => count < 1 && !(error instanceof HttpError && error.status === 404) });
  // The last result of each control, to say whether the last analysis could check this finding again. Read only while a finding is open.
  const controls = useQuery<ControlResultRow[]>({ queryKey: ['sentinel', 'controls', 'results'], queryFn: () => apiFetch('/sentinel/controls'), enabled: Boolean(findingId), staleTime: 30_000, retry: 1 });
  const f = query.data;
  const control = f && !controls.isLoading ? controlFor(f, controls.isError ? null : controls.data) : null;
  const status = f && !controls.isLoading ? standing(f, control, f.events) : null;
  const evidence = f ? evidenceLines(f.evidence ?? {}) : [];
  return (
    <Drawer
      open={Boolean(findingId)} onClose={onClose}
      title={f?.ruleName ?? 'Constat'}
      subtitle={f ? <>{f.subjectLabel} · {SCOPE_LABEL[f.subjectScope]}{f.environment && f.environment !== SCOPE_LABEL[f.subjectScope] ? ` · ${f.environment}` : ''}</> : undefined}
      footer={f?.identityId ? <Link href={`/sentinel/identities/${f.identityId}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir ce compte et ses autres constats<ArrowRight size={14} aria-hidden /></Link> : undefined}
    >
      {query.isLoading && <Loading />}
      {query.isError && (query.error instanceof HttpError && query.error.status === 404
        ? <p role="alert" className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">Ce constat est introuvable : le lien est erroné, le constat a été supprimé, ou il appartient à une autre organisation.</p>
        : <LoadError error={query.error} onRetry={() => void query.refetch()} />)}
      {f && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-1.5"><SeverityChip severity={f.severity} /><FindingStateChip state={f.state} />{f.confidence && <span title={CONFIDENCE_META[f.confidence].help} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${CONFIDENCE_META[f.confidence].chip}`}>{CONFIDENCE_META[f.confidence].label}</span>}<span className="text-xs text-slate-500 dark:text-slate-400">{TREND_LABEL[f.trend] ?? f.trend}</span></div>

          {status ? (
            <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${STANDING_TONE[status.tone]}`}>
              <p className="font-semibold">{status.title}</p>
              <p className="mt-0.5 leading-5 opacity-90">{status.text}</p>
            </div>
          ) : <div className="h-16 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Fact label="Première détection" value={dateTime(f.firstDetectedAt)} />
            <Fact label="Dernière observation" value={dateTime(f.lastObservedAt)} />
            {f.resolvedAt && <Fact label="Résolu le" value={dateTime(f.resolvedAt)} />}
            <Fact label="Données lues le" value={f.collectedAt ? dateTime(f.collectedAt) : 'Non renseigné'} />
            {f.reopenCount > 0 && <Fact label="Réapparitions" value={String(f.reopenCount)} />}
          </dl>

          {f.isDuplicate && <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">Le même risque est aussi visible sur l’autre source de cette identité confirmée : il n’est compté qu’une fois.</p>}

          <Section title="Preuve collectée" hint={`Valeurs enregistrées par la collecte${f.collectedAt ? ` du ${dateTime(f.collectedAt)}` : ''}${f.environment ? ` (${f.environment})` : ''}, telles que lues dans la source.`}>
            {evidence.length > 0 ? (
              <dl className="divide-y divide-slate-200/70 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/40">
                {evidence.map((line) => <div key={line.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2 text-xs"><dt className="font-medium text-slate-500 [overflow-wrap:anywhere] dark:text-slate-400">{line.label}</dt><dd className="font-mono [overflow-wrap:anywhere] text-[11.5px] text-slate-900 dark:text-slate-100">{line.value}</dd></div>)}
              </dl>
            ) : <p className="rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">Aucune valeur de preuve n’a été enregistrée pour ce constat.</p>}
          </Section>

          {f.rule && (
            <Section title="Pourquoi c’est un risque" hint="Explication du contrôle par Humely, la même pour chaque constat de ce contrôle.">
              <p>{f.rule.description} {f.rule.rationale}</p>
              <p className="mt-2 text-[13px] text-slate-600 dark:text-slate-400"><span className="font-semibold text-slate-700 dark:text-slate-300">Ce que ce contrôle ne voit pas.</span> {f.rule.limits}</p>
            </Section>
          )}

          {f.recommendation && (
            <Section title="Que faire">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{f.recommendation.title}</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5">{f.recommendation.steps.map((step) => <li key={step}>{step}</li>)}</ol>
              {/* An open finding outside any running exception supports its recommendation, which the page then opens and shows; otherwise, the whole list. */}
              {f.state === 'OPEN' && !f.exception?.active
                ? <Link href={`/sentinel/recommendations#${f.recommendation.key}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir cette recommandation et son suivi<ExternalLink size={12} aria-hidden /></Link>
                : <Link href="/sentinel/recommendations" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Toutes les recommandations<ExternalLink size={12} aria-hidden /></Link>}
            </Section>
          )}

          <ExceptionSection finding={f} />

          <Section title="Historique" hint={f.events.length >= 50 ? 'Les 50 derniers événements.' : 'Chaque changement d’état enregistré par une analyse.'}>
            {f.events.length > 0 ? (
              <ol className="relative space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
                {timeline(f.events).map((e) => <li key={e.key} className="relative text-xs"><span aria-hidden className={`absolute -left-[21px] top-1 size-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${e.dot}`} /><span className="font-semibold text-slate-800 dark:text-slate-200">{e.label}</span><span className="block text-slate-500 dark:text-slate-400">{e.at}</span></li>)}
              </ol>
            ) : <p className="text-xs text-slate-500 dark:text-slate-400">Aucun événement enregistré.</p>}
          </Section>

          <p className="border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">Contrôle <code>{f.ruleId}</code>, version {f.ruleVersion}.</p>
        </div>
      )}
    </Drawer>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div><dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</dt><dd className="mt-0.5 font-medium tabular-nums text-slate-900 dark:text-slate-100">{value}</dd></div>
);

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
