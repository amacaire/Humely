"use client";

import { AlertTriangle, Dices, Eraser, Eye, EyeOff, KeyRound, LockKeyhole, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { PasswordSimulatorItem } from '../../../lib/course-content';
import { loadEngine, MAX_ANALYSED_LENGTH, toEstimate, type Zxcvbn } from '../../../lib/password-health/strength/password-strength.service';
import { STRENGTH_ORDER } from '../../../lib/password-health/strength/password-strength.types';
import { analyzePassword, LEVEL_LABEL, type PasswordAnalysis } from '../../../lib/password-simulator/analysis';
import { generatePassword } from '../../../lib/password-simulator/generator';
import { RISK_LABEL } from '../../../lib/password-simulator/time';
import { AdvicePanel, AnalysisPanel, BruteForceExplainer, ScenarioCards } from './SimulatorResults';
import { LEVEL_THEME, RISK_THEME } from './simulator-theme';

export const PRIVACY_NOTICE = 'Votre mot de passe est analysé localement dans votre navigateur et n’est ni transmis ni enregistré.';

const LEVEL_SENTENCE = {
  VERY_WEAK: 'Trouvé presque aussitôt par n’importe quel pirate.',
  WEAK: 'Il résiste mal : un pirate équipé le trouve rapidement.',
  FAIR: 'Correct face à une attaque limitée, fragile si une base de mots de passe est volée.',
  STRONG: 'Solide face à la plupart des attaques. Plus long, il serait hors d’atteinte.',
  VERY_STRONG: 'Excellent : hors d’atteinte, même dans le pire des cas.',
} as const;

// Public, made-up examples to try (never anyone's real password). They are only ever put in the field when the learner clicks one.
const EXAMPLES = [
  { label: 'Une suite classique', value: '123456' },
  { label: 'Mot courant + chiffres', value: 'azerty123' },
  { label: 'Mot + année + symbole', value: 'Bonjour2026!' },
  { label: 'Aléatoire, 14 caractères', value: 'V7#mQ9!pL2@xR8' },
  { label: 'Phrase de 5 mots', value: 'Tulipe-Garage-Rivière-Fanfare-Citron' },
];

const iconButton = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 motion-reduce:transition-none';
const secondaryButton = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-700 outline-none transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-violet-500/50 dark:hover:bg-violet-500/10 motion-reduce:transition-none';

/** Five segments that fill up to the level reached, in the colour of that level (red → green). */
function StrengthMeter({ analysis }: { analysis: PasswordAnalysis | null }) {
  const level = analysis?.level ?? null;
  const theme = level ? LEVEL_THEME[level] : null;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Robustesse</span>
        <span aria-live="polite" className={`text-sm font-bold ${theme ? theme.text : 'text-slate-400 dark:text-slate-500'}`}>{level ? LEVEL_LABEL[level] : 'En attente'}</span>
      </div>
      <div role="meter" aria-label="Niveau de robustesse" aria-valuemin={0} aria-valuemax={5} aria-valuenow={analysis ? analysis.levelIndex + 1 : 0} aria-valuetext={level ? LEVEL_LABEL[level] : 'Aucun mot de passe saisi'} className="mt-2 grid grid-cols-5 gap-1.5">
        {STRENGTH_ORDER.map((step, i) => (
          <span key={step} className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <span className={`block h-full w-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none ${theme ? theme.bar : ''} ${analysis && i <= analysis.levelIndex ? 'scale-x-100' : 'scale-x-0'}`} />
          </span>
        ))}
      </div>
      <ul aria-hidden className="mt-1.5 grid grid-cols-5 gap-1.5 text-[10px] font-medium text-slate-400 dark:text-slate-500">
        {STRENGTH_ORDER.map((step) => <li key={step} className="truncate text-center">{LEVEL_LABEL[step]}</li>)}
      </ul>
      {level && <p className="mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{LEVEL_SENTENCE[level]}</p>}
    </div>
  );
}

/** The estimate everyone looks at first: the shortest of the three times, i.e. the worst case for this password. */
function CrackTimeHero({ analysis, state }: { analysis: PasswordAnalysis | null; state: 'empty' | 'loading' | 'failed' | 'ready' }) {
  if (!analysis) {
    return (
      <div className="flex min-h-[9.5rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center dark:border-slate-700 dark:bg-slate-800/40" aria-busy={state === 'loading'}>
        <LockKeyhole size={26} aria-hidden className="text-slate-300 dark:text-slate-600" />
        <p className="mt-3 text-sm font-medium text-slate-500 dark:text-slate-400">
          {state === 'failed' ? 'Le moteur d’analyse n’a pas pu se charger. Rechargez la page.' : state === 'loading' ? 'Chargement du moteur d’analyse…' : 'Saisissez un mot de passe : le temps pour le retrouver s’affichera ici.'}
        </p>
      </div>
    );
  }
  const worst = analysis.scenarios.reduce((a, b) => (b.secondsLog10 < a.secondsLog10 ? b : a));
  const theme = RISK_THEME[worst.risk];
  const RiskIcon = worst.risk === 'low' ? ShieldCheck : worst.risk === 'moderate' ? AlertTriangle : ShieldAlert;
  return (
    <div className="rounded-2xl bg-slate-900 px-6 py-7 text-center text-white shadow-lg ring-1 ring-slate-800 dark:bg-slate-950 dark:ring-slate-700 sm:px-10 sm:py-9" role="status">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Temps estimé pour le retrouver</p>
      <p className={`mt-3 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl ${worst.risk === 'critical' ? 'text-red-400' : worst.risk === 'high' ? 'text-orange-400' : worst.risk === 'moderate' ? 'text-yellow-300' : 'text-emerald-400'}`}>{worst.duration.label}</p>
      <p className="mt-1.5 min-h-6 text-base text-slate-300">{worst.duration.detail}</p>
      <p className="mt-4 text-xs text-slate-400">Dans le pire des cas des trois scénarios : <span className="font-semibold text-slate-200">{worst.scenario.label.toLowerCase()}</span></p>
      <span className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${theme.chip}`}><RiskIcon size={13} aria-hidden />{RISK_LABEL[worst.risk]}</span>
    </div>
  );
}

/**
 * The password simulator (PASSWORD_SIMULATOR): the learner types any password and sees at once how strong it is, why, and how long an attacker
 * would need under three theoretical scenarios. Everything is computed here, in the browser: the password lives in this component's state and in
 * the input, is handed to pure functions (lib/password-simulator) and to the local zxcvbn-ts engine, and goes nowhere else — no request, no
 * storage, no log. It is not kept when the learner clears the field or leaves the screen. Practice, not a graded question: nothing gates "Suivant".
 */
export function PasswordSimulatorView({ item }: { item: PasswordSimulatorItem }) {
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [engine, setEngine] = useState<Zxcvbn | null>(null);
  const [failed, setFailed] = useState(false);

  // The dictionaries are loaded once, only when this screen is opened (they stay out of every other page's bundle).
  useEffect(() => {
    let alive = true;
    loadEngine('full').then((e) => { if (alive) setEngine(() => e); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  // Best effort: nothing typed stays in the field once the learner leaves the screen.
  useEffect(() => {
    const input = inputRef.current;
    return () => { if (input) input.value = ''; };
  }, []);

  const analysis = useMemo(() => {
    if (!engine || !password) return null;
    try { return analyzePassword(password, toEstimate(engine(password.slice(0, MAX_ANALYSED_LENGTH)))); } catch { return null; }
  }, [engine, password]);
  const state = password === '' ? 'empty' : failed ? 'failed' : engine ? 'ready' : 'loading';

  const set = (value: string, reveal = false) => { setPassword(value); if (reveal) setVisible(true); };
  const clear = () => { setPassword(''); inputRef.current?.focus(); };

  return (
    <div className="space-y-6">
      <header>
        <span className="inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-700 ring-1 ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30"><KeyRound size={12} aria-hidden />Simulateur</span>
        <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">{item.title || 'Testez la solidité d’un mot de passe'}</h2>
        {item.intro && <p className="mt-2 max-w-3xl text-[15px] leading-7 text-slate-600 dark:text-slate-300">{item.intro}</p>}
      </header>

      <section aria-label="Saisie du mot de passe" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <label htmlFor={fieldId} className="block text-sm font-semibold text-slate-800 dark:text-slate-200">Mot de passe à tester</label>
        <div className="mt-2 flex items-center gap-1 rounded-xl border border-slate-300 bg-white pl-3.5 pr-1.5 focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-100 dark:border-slate-700 dark:bg-slate-900 dark:focus-within:ring-violet-500/20">
          <input
            ref={inputRef}
            id={fieldId}
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(e) => set(e.target.value)}
            maxLength={MAX_ANALYSED_LENGTH}
            placeholder="Saisissez ou collez un mot de passe pour le tester"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            data-bwignore="true"
            data-form-type="other"
            className="min-h-12 min-w-0 flex-1 bg-transparent font-mono text-base text-slate-900 outline-none placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <button type="button" onClick={clear} disabled={password === ''} aria-label="Effacer le mot de passe" title="Effacer" className={`${iconButton} disabled:pointer-events-none disabled:opacity-30`}><Eraser size={18} aria-hidden /></button>
          <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} title={visible ? 'Masquer' : 'Afficher'} className={iconButton}>{visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
        </div>
        <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-500 dark:text-slate-400"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />{PRIVACY_NOTICE}</p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => set(generatePassword(), true)} className={secondaryButton}><Dices size={16} aria-hidden />Générer un mot de passe aléatoire</button>
          <span className="text-xs text-slate-500 dark:text-slate-400">ou testez un exemple :</span>
          {EXAMPLES.map((ex) => (
            <button key={ex.label} type="button" onClick={() => set(ex.value, true)} className="inline-flex min-h-9 items-center rounded-full bg-slate-100 px-3 text-xs font-semibold text-slate-700 outline-none transition-colors hover:bg-violet-100 hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-violet-500/20 dark:hover:text-violet-200 motion-reduce:transition-none">{ex.label}</button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Essayez différents types de mots de passe : un mot courant, une date, une suite de touches, une longue phrase… et comparez.</p>

        <div className="mt-6"><StrengthMeter analysis={analysis} /></div>
      </section>

      <CrackTimeHero analysis={analysis} state={state} />

      {analysis && (
        <div className="lx-rise space-y-6">
          <ScenarioCards analysis={analysis} />
          <AnalysisPanel analysis={analysis} />
          <AdvicePanel advice={analysis.advice} />
        </div>
      )}

      <BruteForceExplainer />

      {item.debrief && <p className="rounded-2xl bg-violet-50 px-5 py-4 text-[15px] leading-7 text-violet-950 ring-1 ring-violet-100 dark:bg-violet-500/10 dark:text-violet-100 dark:ring-violet-500/20">{item.debrief}</p>}
    </div>
  );
}
