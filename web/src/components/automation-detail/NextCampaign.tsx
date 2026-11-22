"use client";

import { AlertTriangle, CheckCircle2, Clock, Pause, Play, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { skillLabel } from '../../lib/scenario-skills';
import { dateParts, explainDecision, levelLabel, moveOf, plural, type CampaignPoint, type Explanation } from './automation-detail-model';
import { DifficultyChip, Fact, primaryButton, secondaryButton, Section } from './parts';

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
  targetCount: number;
};

export type NextRunPreview = {
  nextRunAt: string | null;
  blocked: boolean;
  reasonCode?: string;
  reason?: string;
  audienceCount: number;
  difficulty?: string;
  scenario?: { id: string; name: string; category: string; learningObjectiveKeys: string[] | null } | null;
  training?: { id: string; title: string } | null;
};

/** What the engine saw, what it decided, and why — three short lines, or the engine's own sentence when its reason is one this page has no wording for. */
function WhyBlock({ explanation, fallback }: { explanation: Explanation | null; fallback: string | null | undefined }) {
  if (!explanation && !fallback) return null;
  return (
    <div className="border-l-2 border-violet-200 pl-4 dark:border-violet-500/40">
      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pourquoi ce choix ?</h4>
      {explanation ? (
        <dl className="mt-2 space-y-2 text-sm leading-5">
          <div><dt className="inline font-medium text-slate-500 dark:text-slate-400">Observé · </dt><dd className="inline text-slate-800 dark:text-slate-200">{explanation.observed}</dd></div>
          <div><dt className="inline font-medium text-slate-500 dark:text-slate-400">Décision · </dt><dd className="inline font-semibold text-slate-900 dark:text-slate-100">{explanation.decision}</dd></div>
          <div><dt className="inline font-medium text-slate-500 dark:text-slate-400">Raison · </dt><dd className="inline text-slate-800 dark:text-slate-200">{explanation.why}</dd></div>
        </dl>
      ) : (
        <p className="mt-2 text-sm leading-5 text-slate-700 dark:text-slate-300">{fallback}</p>
      )}
    </div>
  );
}

function Skills({ keys }: { keys: string[] | null | undefined }) {
  if (!keys?.length) return null;
  return (
    <div>
      <p className="text-xs text-slate-500 dark:text-slate-400">Ce scénario enseigne</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {keys.map((key) => <li key={key} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">{skillLabel(key)}</li>)}
      </ul>
    </div>
  );
}

/** The day, laid out to be found at a glance: weekday, big date, hour and zone. */
function DateBlock({ iso, tz, label, sub }: { iso: string | null; tz: string; label: string; sub?: ReactNode }) {
  const d = iso ? dateParts(iso, tz) : null;
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      {d ? (
        <>
          <p className="mt-2 text-sm capitalize text-slate-600 dark:text-slate-300">{d.weekday}</p>
          <p className="text-[2.5rem] font-semibold leading-tight tracking-tight text-slate-950 dark:text-slate-100">{d.day} {d.month}</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">{d.year} · {d.time}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">heure de {tz.split('/').pop()?.replace(/_/g, ' ')}</p>
        </>
      ) : (
        <p className="mt-3 text-xl font-semibold text-slate-950 dark:text-slate-100">{sub ?? '—'}</p>
      )}
    </div>
  );
}

/**
 * The next campaign, laid out as what will happen: when, to whom, which scenario, at which level — and why. The values are the ones the engine computes today from the results known today
 * (the same call the scheduler makes), so the page says "prévu" and "calculé aujourd’hui" and never promises a content that could still change. A proposal waiting for approval is the
 * real next step of a manual automation and takes the place of the preview, with its own actions.
 */
export function NextCampaign({
  status, mode, tz, nowMs, nextRun, nextRunAt, startAt, retestFollowUp, proposal, proposalRunAt, latest, currentLevel, suspended, canOperate, pending, onApprove, onDismiss, onActivate,
}: {
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'ARCHIVED';
  mode: 'MANUAL_APPROVAL' | 'AUTOMATIC';
  tz: string;
  /** The clock, read by the caller when something happens — never while rendering. */
  nowMs: number;
  nextRun: NextRunPreview | undefined;
  nextRunAt: string | null;
  startAt: string | null;
  retestFollowUp: boolean;
  proposal: PendingProposal | null;
  proposalRunAt: string | null;
  latest: CampaignPoint | undefined;
  currentLevel: string;
  suspended: boolean;
  canOperate: boolean;
  pending: { approve: boolean; dismiss: boolean; activate: boolean };
  onApprove: (id: string) => void;
  onDismiss: (id: string) => void;
  onActivate: () => void;
}) {
  const automatic = mode === 'AUTOMATIC';

  if (status === 'ARCHIVED' || status === 'COMPLETED') {
    return <Section id="next" title="Prochaine campagne"><p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{status === 'ARCHIVED' ? 'Cette automatisation est archivée : aucune campagne n’est prévue.' : 'Cette automatisation est terminée : aucune campagne n’est prévue.'}</p></Section>;
  }

  // 1 — a proposal waits for a decision: that is the next thing that happens.
  if (proposal) {
    const next = proposal.difficulty;
    const explanation = explainDecision({ reasonCode: proposal.reasonCode, current: currentLevel, next, latest, automatic: false });
    return (
      <Section id="next" title="Prochaine campagne" lead="Une proposition attend votre accord. Rien n’est envoyé tant que vous ne l’avez pas approuvée.">
        <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
          <DateBlock iso={proposalRunAt} tz={tz} label="Proposée pour le" sub="En attente" />
          <div className="space-y-6">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
              <Fact label="Scénario">{proposal.scenarioName ?? 'Scénario'}{proposal.scenarioCategory && <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">{proposal.scenarioCategory}</span>}</Fact>
              <Fact label="Difficulté"><DifficultyChip level={next} /></Fact>
              <Fact label="Destinataires">{plural(proposal.targetCount, 'personne', 'personnes')}</Fact>
            </dl>
            <Skills keys={proposal.scenarioLearningObjectives} />
            {(proposal.trainingTitle || proposal.recommendRetest) && (
              <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">
                {proposal.trainingTitle && <>Formation associée : <span className="font-medium text-slate-900 dark:text-slate-100">{proposal.trainingTitle}</span>. </>}
                {proposal.recommendRetest && 'Un retest ciblé est recommandé.'}
              </p>
            )}
            <WhyBlock explanation={explanation} fallback={proposal.reason} />
            {canOperate && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={() => onApprove(proposal.id)} disabled={pending.approve} className={primaryButton}><CheckCircle2 size={15} aria-hidden />Approuver et lancer…</button>
                <button type="button" onClick={() => onDismiss(proposal.id)} disabled={pending.dismiss} className={secondaryButton}><XCircle size={15} aria-hidden />{pending.dismiss ? 'Écartement…' : 'Écarter'}</button>
              </div>
            )}
          </div>
        </div>
      </Section>
    );
  }

  if (!nextRun) {
    return <Section id="next" title="Prochaine campagne"><div role="status" className="h-24 animate-pulse rounded-xl bg-slate-50 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement de l’aperçu…</span></div></Section>;
  }

  // 2 — the engine cannot prepare one: say why, with the reason it gives.
  if (nextRun.blocked) {
    return (
      <Section id="next" title="Prochaine campagne" lead="Aucune campagne ne peut être préparée pour l’instant.">
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{nextRun.reason ?? 'La campagne ne peut pas être préparée.'}</p>
            {nextRun.reasonCode === 'NO_EMPLOYEES' && <p className="mt-0.5">Ajoutez des personnes à l’audience, ou modifiez-la dans les paramètres.</p>}
          </div>
        </div>
      </Section>
    );
  }

  // 3 — the preview: when (or why not), to whom, what, at which level, and why.
  const paused = status === 'PAUSED';
  const draft = status === 'DRAFT';
  const when = paused ? null : status === 'ACTIVE' ? nextRunAt : startAt && new Date(startAt).getTime() > nowMs ? startAt : null;
  const move = moveOf(currentLevel, nextRun.difficulty, nextRun.reasonCode);
  const explanation = explainDecision({ reasonCode: nextRun.reasonCode, current: currentLevel, next: nextRun.difficulty, latest, automatic });
  const lead = paused
    ? 'L’automatisation est en pause : rien ne partira tant qu’elle n’est pas reprise. Voici ce qui serait préparé à la reprise.'
    : draft
      ? 'Aperçu de la première campagne, calculé aujourd’hui : rien n’est envoyé avant l’activation.'
      : suspended ? 'La suspension des automatisations bloque cette campagne tant qu’elle dure.' : automatic ? 'Elle partira automatiquement, sans validation de votre part.' : 'Une proposition vous sera soumise ce jour-là : rien ne part sans votre accord.';

  return (
    <Section id="next" title="Prochaine campagne" lead={lead}>
      <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
        <DateBlock
          iso={when}
          tz={tz}
          label={paused ? 'En pause' : draft ? 'Première campagne' : 'Prévue le'}
          sub={paused ? <span className="flex items-center gap-2"><Pause size={20} aria-hidden className="text-amber-600" />À la reprise</span> : draft ? 'À l’activation' : 'À planifier'}
        />
        <div className="space-y-6">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
            <Fact label="Scénario">{nextRun.scenario?.name ?? '—'}{nextRun.scenario?.category && <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">{nextRun.scenario.category}</span>}</Fact>
            <Fact label="Difficulté">
              <DifficultyChip level={nextRun.difficulty} />
              {move !== 'keep' && move !== 'start' && <span className="mt-0.5 block text-xs font-normal text-slate-500 dark:text-slate-400">{move === 'raise' ? 'Relevée' : 'Abaissée'} depuis « {levelLabel(currentLevel)} »</span>}
            </Fact>
            <Fact label="Destinataires">{plural(nextRun.audienceCount, 'personne', 'personnes')}</Fact>
          </dl>
          <Skills keys={nextRun.scenario?.learningObjectiveKeys} />
          {nextRun.training && <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">Formation associée : <span className="font-medium text-slate-900 dark:text-slate-100">{nextRun.training.title}</span></p>}
          {status === 'ACTIVE' && retestFollowUp && (
            <p className="flex items-start gap-2 text-sm leading-5 text-slate-700 dark:text-slate-300"><Clock size={15} aria-hidden className="mt-0.5 shrink-0 text-amber-600" />Date avancée : le dernier résultat a déclenché une vérification rapprochée plutôt que d’attendre la cadence normale.</p>
          )}
          <WhyBlock explanation={explanation} fallback={nextRun.reason} />
          <p className="text-xs leading-4 text-slate-500 dark:text-slate-400">Choix calculé aujourd’hui d’après les résultats connus ; il peut changer si de nouveaux résultats arrivent avant l’envoi.</p>
          {draft && canOperate && (
            <button type="button" onClick={onActivate} disabled={pending.activate} className={primaryButton}><Play size={15} aria-hidden />{pending.activate ? 'Activation…' : 'Tout est correct, activer'}</button>
          )}
        </div>
      </div>
    </Section>
  );
}
