"use client";

import Link from 'next/link';
import { ArrowRight, Info } from 'lucide-react';
import { BAND_META, LEVEL_META, MATURITY_THRESHOLDS, SUPPORT_META, type EmployeeProfile } from '../../../lib/risk';
import { BEHAVIOR_TEACHING, assessedText, evolutionReading, needMeaning } from '../../../lib/risk-people';
import { ConfidenceMeter } from '../ConfidenceMeter';
import { FOCUS } from '../risk-ui';
import { IndexGauge } from './PersonRow';
import { IndexHistory } from './IndexHistory';
import { NeedDot } from './need-style';

const H = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400';
const BTN_PRIMARY = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500';
const BTN_SECONDARY = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800';
const TONE = { good: 'text-emerald-700 dark:text-emerald-300', bad: 'text-orange-700 dark:text-orange-300', neutral: 'text-slate-700 dark:text-slate-300' } as const;

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</dt><dd className="mt-1">{children}</dd></div>;
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t border-slate-100 pt-5 dark:border-slate-800">
      <div className="mb-3 flex items-baseline justify-between gap-3"><h4 className="text-sm font-bold text-slate-950 dark:text-slate-100">{title}</h4>{aside}</div>
      {children}
    </section>
  );
}

/**
 * The understanding of ONE person, built only from what the evaluation really holds: where they stand and how far the figure can be trusted, the behaviour to work
 * on (what was observed, why it matters in general, the reflex to strengthen), the four behaviours, the index over the readings that exist, and the ways to help —
 * each one an existing screen. Nothing here is a verdict: an evaluation describes behaviours in simulation, it does not judge the person.
 */
export function PersonProfile({ data, onAssign, observationsLimit = 3 }: { data: EmployeeProfile; onAssign: () => void; observationsLimit?: number }) {
  const c = data.current;
  const need = data.support?.need ?? 'NOT_MEASURED';

  // Nothing measured: an explanation, never a score and never a verdict.
  if (!c || c.score === null) {
    const meaning = needMeaning('NOT_MEASURED', false);
    return (
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><NeedDot need="NOT_MEASURED" />{meaning.headline}</p>
          <p className="mt-1.5 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{meaning.detail}</p>
          <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">Une personne non mesurée n’est pas une personne à risque : l’absence de données n’est pas non plus une preuve de sécurité.</p>
        </div>
        {data.suggestedActions.length > 0 && (
          <Section title="Pour obtenir une première évaluation">
            <div className="flex flex-wrap gap-2">{data.suggestedActions.filter((a) => a.href).map((a) => <Link key={a.code} href={a.href as string} className={`${BTN_PRIMARY} ${FOCUS}`}>{a.label}<ArrowRight size={13} aria-hidden /></Link>)}</div>
            <p className="mt-2.5 text-[11px] leading-4 text-slate-600 dark:text-slate-400">Rien n’est envoyé d’ici : l’action ouvre l’écran correspondant, où vous confirmez.</p>
          </Section>
        )}
      </div>
    );
  }

  const fragile = c.reliability === 'LOW';
  const meaning = needMeaning(need, fragile);
  const evolution = evolutionReading({ score: c.score, evolution: c.evolution, trendChange: c.trendChange, trendWindowDays: c.trendWindowDays });
  const behaviors = data.behaviors ?? [];
  const focus = data.workOn ? behaviors.find((b) => b.key === data.workOn?.key) : undefined;
  const teaching = data.workOn ? BEHAVIOR_TEACHING[data.workOn.key] : null;
  const assign = data.suggestedActions.find((a) => a.code === 'ASSIGN_TRAINING');
  const links = data.suggestedActions.filter((a) => a.code !== 'ASSIGN_TRAINING' && a.href);

  return (
    <div className="space-y-5">
      {/* Where they stand */}
      <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><NeedDot need={need} /><span className="sr-only">{SUPPORT_META[need].label} : </span>{meaning.headline}</p>
        <p className="mt-1.5 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{meaning.detail}</p>
        <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-slate-200/70 pt-4 dark:border-slate-700/70">
          <Stat label="Indice de risque (plus bas = mieux)">
            <p className="flex items-baseline gap-1.5"><span className="text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{c.score}</span><span className="text-sm text-slate-500 dark:text-slate-400">/ 100</span></p>
            <div className="mt-2"><IndexGauge score={c.score} fragile={fragile} /></div>
            <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">{c.riskLevel ? `Niveau ${LEVEL_META[c.riskLevel].label.toLowerCase()}` : ''}</p>
          </Stat>
          <Stat label="Fiabilité de la lecture">
            <ConfidenceMeter confidence={c.confidence} />
            <p className="mt-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">{fragile ? 'Encore fragile : peu de simulations reçues, à confirmer avec les prochaines.' : c.reliability === 'HIGH' ? 'Assez de simulations pour s’y fier.' : 'Exploitable, à consolider avec les prochaines simulations.'}</p>
          </Stat>
          <Stat label="Évolution">
            <p className={`text-[13px] font-semibold ${TONE[evolution.tone]}`}>{evolution.symbol && <span aria-hidden className="mr-1">{evolution.symbol}</span>}{evolution.label}</p>
            {evolution.detail && <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{evolution.detail}{c.previousScore !== null && evolution.comparable ? ` (${c.previousScore} → ${c.score})` : ''}</p>}
            {!evolution.comparable && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Ce n’est pas une absence de progrès : il manque une évaluation fiable à comparer.</p>}
          </Stat>
          <Stat label="Dernière évaluation">
            <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{assessedText(c.lastAssessmentAt).replace(/^Évaluée /, '').replace(/^./, (ch) => ch.toUpperCase())}</p>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{c.exposureCount} simulation{c.exposureCount > 1 ? 's' : ''} reçue{c.exposureCount > 1 ? 's' : ''}</p>
          </Stat>
        </dl>
      </div>

      {/* The behaviour to work on */}
      {data.workOn && focus && teaching ? (
        <Section title={`À travailler en premier : ${data.workOn.label}`} aside={<span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${BAND_META[focus.band].chip}`}>{BAND_META[focus.band].label}</span>}>
          <dl className="space-y-3.5">
            <div><dt className={H}>Ce qui a été observé</dt><dd className="mt-1 text-[14px] font-medium leading-6 text-slate-900 dark:text-slate-100">{focus.finding}</dd></div>
            <div><dt className={H}>Pourquoi c’est important</dt><dd className="mt-1 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{teaching.why}</dd></div>
            <div><dt className={H}>Le réflexe à renforcer</dt><dd className="mt-1 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{focus.definition}</dd></div>
          </dl>
        </Section>
      ) : (
        <Section title="Comportement à travailler">
          <p className="text-[13px] leading-6 text-slate-700 dark:text-slate-300">Aucun comportement n’est à travailler en priorité : ce qui est mesuré est solide, ou rien n’a encore pu être observé sur les autres points.</p>
        </Section>
      )}

      {/* The four behaviours */}
      {behaviors.length > 0 && (
        <Section title="Les quatre comportements">
          <ul className="space-y-3">
            {behaviors.map((b) => {
              const band = BAND_META[b.band];
              return (
                <li key={b.key}>
                  <div className="flex items-baseline justify-between gap-3"><span className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">{b.label}</span><span className={`text-xs font-semibold ${band.text}`}>{b.mastery === null ? 'Pas encore mesuré' : `${band.label} · ${b.mastery}/100`}</span></div>
                  <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={b.mastery === null ? `${b.label} : pas encore mesuré` : `${b.label} : maîtrise ${b.mastery} sur 100, niveau ${band.label}`}>
                    {b.mastery !== null && <div className={`h-full rounded-full ${band.bar}`} style={{ width: `${b.mastery}%` }} />}
                    {[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-px bg-white dark:bg-slate-900" style={{ left: `${t}%` }} />)}
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{b.finding}</p>
                </li>
              );
            })}
          </ul>
          {behaviors.some((b) => b.band === 'NOT_MEASURED') && <p className="mt-3 text-[11px] leading-4 text-slate-600 dark:text-slate-400">« Pas encore mesuré » n’est pas un mauvais résultat : rien n’a pu être observé sur ce point.</p>}
          {data.observations.length > 0 && (
            <details className="mt-3 text-xs text-slate-700 dark:text-slate-300" open={data.observations.length <= observationsLimit}>
              <summary className="cursor-pointer rounded font-semibold text-slate-800 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200">Faits relevés ({data.observations.length})</summary>
              <ul className="mt-2 space-y-1.5">{data.observations.map((o) => <li key={o} className="flex gap-2 leading-5"><span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" />{o}</li>)}</ul>
              <p className="mt-2 text-[11px] leading-4 text-slate-600 dark:text-slate-400">Des faits relevés en simulation : un exercice d’entraînement, pas une preuve d’intention.</p>
            </details>
          )}
        </Section>
      )}

      {/* Evolution */}
      <Section title="Évolution de l’indice"><IndexHistory history={data.history} /></Section>

      {/* Ways to help */}
      {(assign || links.length > 0 || teaching) && (
        <Section title="Pistes d’accompagnement">
          {(assign || links.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {assign && <button type="button" onClick={onAssign} className={`${BTN_PRIMARY} ${FOCUS}`}>{assign.label}<ArrowRight size={13} aria-hidden /></button>}
              {links.map((a) => <Link key={a.code} href={a.href as string} className={`${assign ? BTN_SECONDARY : BTN_PRIMARY} ${FOCUS}`}>{a.label}</Link>)}
            </div>
          )}
          {teaching && (
            <div className="mt-4">
              <p className={H}>Idées pour l’échange</p>
              <ul className="mt-2 space-y-1.5">{teaching.ideas.map((idea) => <li key={idea} className="flex gap-2 text-[13px] leading-6 text-slate-700 dark:text-slate-300"><span aria-hidden className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />{idea}</li>)}</ul>
            </div>
          )}
          <p className="mt-3 flex items-start gap-2 text-[11px] leading-4 text-slate-600 dark:text-slate-400"><Info size={12} aria-hidden className="mt-0.5 shrink-0" />Rien n’est envoyé d’ici : chaque action ouvre l’écran correspondant, où vous confirmez. Ces pistes s’appuient sur des comportements observés en simulation ; elles ne justifient pas à elles seules une décision à l’égard de la personne.</p>
        </Section>
      )}
    </div>
  );
}
