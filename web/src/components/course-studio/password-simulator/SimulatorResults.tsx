"use client";

import { AlertTriangle, Check, CheckCircle2, Globe, Hourglass, Lightbulb, ShieldAlert, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import { bitsOf, type Advice, type AdviceTone, type PasswordAnalysis } from '../../../lib/password-simulator/analysis';
import { DISCLAIMER, formatMagnitude, RISK_LABEL, type AttackScenarioId, type ScenarioResult } from '../../../lib/password-simulator/time';
import { RISK_THEME } from './simulator-theme';

const SCENARIO_ICON: Record<AttackScenarioId, React.ElementType> = { online: Globe, 'offline-fast': Zap, 'offline-slow': Hourglass };
const RISK_ICON = { critical: ShieldAlert, high: AlertTriangle, moderate: AlertTriangle, low: ShieldCheck } as const;

const cardClass = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const eyebrowClass = 'text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400';

/* ─── The attack scenarios ──────────────────────────────────────────────────────────────────────────────────────────── */

function ScenarioCard({ result }: { result: ScenarioResult }) {
  const Icon = SCENARIO_ICON[result.scenario.id];
  const RiskIcon = RISK_ICON[result.risk];
  const theme = RISK_THEME[result.risk];
  return (
    <li className={`${cardClass} flex flex-col`}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200"><Icon size={18} /></span>
        <h4 className="text-sm font-bold leading-tight text-slate-900 dark:text-slate-100">{result.scenario.label}</h4>
      </div>
      <p className="mt-3 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{result.scenario.method}</p>
      <p className={`mt-4 text-2xl font-bold leading-tight tracking-tight transition-colors motion-reduce:transition-none ${theme.text}`}>{result.duration.label}</p>
      <p className="mt-1 min-h-5 text-[13px] text-slate-500 dark:text-slate-400">{result.duration.detail}</p>
      <span className={`mt-3 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${theme.chip}`}><RiskIcon size={13} aria-hidden />{RISK_LABEL[result.risk]}</span>
      <p className="mt-4 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{result.scenario.lesson}</p>
      <p className="mt-auto pt-4 text-[11px] leading-4 text-slate-400 dark:text-slate-500">{result.scenario.hypothesis}</p>
    </li>
  );
}

export function ScenarioCards({ analysis }: { analysis: PasswordAnalysis }) {
  return (
    <section aria-labelledby="sim-scenarios">
      <h3 id="sim-scenarios" className={eyebrowClass}>Trois scénarios d’attaque</h3>
      <ul className="mt-3 grid gap-4 md:grid-cols-3">
        {analysis.scenarios.map((r) => <ScenarioCard key={r.scenario.id} result={r} />)}
      </ul>
      <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
        <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" /><span>{DISCLAIMER} Il s’agit d’un calcul : aucun mot de passe n’est réellement attaqué.</span>
      </p>
    </section>
  );
}

/* ─── The analysis ──────────────────────────────────────────────────────────────────────────────────────────────────── */

export function AnalysisPanel({ analysis }: { analysis: PasswordAnalysis }) {
  const figures = [
    { label: 'Combinaisons théoriques', value: formatMagnitude(analysis.theoreticalLog10), text: `Tout ce qu’une recherche à l’aveugle devrait couvrir pour ${analysis.length} caractères pris parmi ${analysis.poolSize}. C’est un plafond, pas la réalité.` },
    { label: 'Tentatives estimées', value: formatMagnitude(analysis.guessesLog10), text: 'Le nombre d’essais avant de tomber dessus, pour un pirate qui connaît les mots courants, les suites et les astuces. C’est ce chiffre qui donne les temps ci-dessus.' },
    { label: 'Entropie estimée', value: `${Math.round(bitsOf(analysis.guessesLog10))} bits`, text: 'La même imprévisibilité en bits : chaque bit de plus double le travail du pirate.' },
  ];
  return (
    <section aria-labelledby="sim-analysis" className="grid gap-4 lg:grid-cols-2">
      <div className={cardClass}>
        <h3 id="sim-analysis" className={eyebrowClass}>Ce qui a été analysé</h3>
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {analysis.criteria.map((c) => (
            <li key={c.id} className="flex items-start gap-3 py-2.5">
              <span aria-hidden className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.ok ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' : 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'}`}>{c.ok ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}</span>
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-slate-800 dark:text-slate-200">{c.label}<span className="sr-only"> : {c.ok ? 'satisfaisant' : 'à améliorer'}</span></p>
                <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">{c.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className={cardClass}>
        <h3 className={eyebrowClass}>Trois chiffres à ne pas confondre</h3>
        <dl className="mt-3 space-y-4">
          {figures.map((f) => (
            <div key={f.label} className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">{f.label}</dt>
              <dd className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{f.value}</dd>
              <dd className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{f.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/* ─── Advice ────────────────────────────────────────────────────────────────────────────────────────────────────────── */

const ADVICE_STYLE: Record<AdviceTone, { icon: React.ElementType; badge: string }> = {
  warn: { icon: AlertTriangle, badge: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  tip: { icon: Lightbulb, badge: 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300' },
  good: { icon: CheckCircle2, badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
};

export function AdvicePanel({ advice }: { advice: Advice[] }) {
  return (
    <section aria-labelledby="sim-advice" className={cardClass}>
      <h3 id="sim-advice" className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100"><Sparkles size={18} aria-hidden className="text-violet-500" />Comment améliorer votre mot de passe ?</h3>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {advice.map((a) => {
          const { icon: Icon, badge } = ADVICE_STYLE[a.tone];
          return (
            <li key={a.id} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3.5 dark:border-slate-800">
              <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${badge}`}><Icon size={16} /></span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100">{a.title}</p>
                <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{a.text}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ─── Brute force, explained ────────────────────────────────────────────────────────────────────────────────────────── */

const STEPS = [
  { title: 'Essayer, encore et encore', text: 'Une attaque par force brute consiste à tester des mots de passe l’un après l’autre jusqu’à trouver le bon. Un logiciel le fait à votre place, sans se lasser.' },
  { title: 'Les plus probables d’abord', text: 'Le pirate ne teste pas au hasard. Il commence par les mots de passe les plus courants, les mots du dictionnaire, les prénoms, les dates et leurs variantes (a → @), puis élargit.' },
  { title: 'Le temps joue pour vous', text: 'Chaque caractère ou mot ajouté multiplie le nombre d’essais nécessaires. C’est pourquoi un secret long et imprévisible tient des années là où un court tombe en quelques secondes.' },
];

export function BruteForceExplainer() {
  return (
    <section aria-labelledby="sim-brute" className="rounded-2xl bg-gradient-to-br from-violet-50 to-indigo-50 p-5 ring-1 ring-violet-100 dark:from-violet-500/10 dark:to-indigo-500/10 dark:ring-violet-500/20 sm:p-6">
      <h3 id="sim-brute" className="text-lg font-bold text-slate-900 dark:text-slate-100">Comment fonctionne une attaque par force brute ?</h3>
      <ol className="mt-4 grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3">
            <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-xs font-bold text-white">{i + 1}</span>
            <div><p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.title}</p><p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{s.text}</p></div>
          </li>
        ))}
      </ol>
    </section>
  );
}
