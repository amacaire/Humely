'use client';

import { AlertTriangle, ArrowDown, Check, Dices, Eraser, Eye, EyeOff, Info, RotateCcw } from 'lucide-react';
import { memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { loadEngine, MAX_ANALYSED_LENGTH, toEstimate, type Zxcvbn } from '../../../lib/password-health/strength/password-strength.service';
import { STRENGTH_ORDER, type PasswordStrengthLevel } from '../../../lib/password-health/strength/password-strength.types';
import { analyzePassword, LEVEL_LABEL, type PasswordAnalysis } from '../../../lib/password-simulator/analysis';
import { normalizeForAnalysis } from '../../../lib/password-simulator/composition';
import { generatePassword } from '../../../lib/password-simulator/generator';
import { ATTACK_SCENARIOS, formatMagnitude, type RiskLevel } from '../../../lib/password-simulator/time';
import { QUICK_EXAMPLES, SCENARIO_COPY, SCENARIO_ORDER } from './content';
import { LEVEL_CAVEAT, LEVEL_SENTENCE, weaknessesOf } from './explain';
import { isCappedByLength, needlePercent, NON_LATIN, strengthsOf, TIME_TICKS, timePercent } from './tester-model';

/**
 * The free password tester. The password lives in this component's state and nowhere else: the field has no name and sits in no form, no
 * request is ever built from it, nothing is written to storage, cookies, the URL, the console or the audience measurement. It is handed to pure
 * functions and to the local zxcvbn-ts engine (lib/password-health/strength), whose code and dictionaries are fetched from this site, once,
 * without the input. Clearing the field or leaving the page (pagehide) empties the state and the field.
 */

export const ZONE_COLOR: Record<PasswordStrengthLevel, string> = { VERY_WEAK: '#dc2626', WEAK: '#ea580c', FAIR: '#d97706', STRONG: '#16a34a', VERY_STRONG: '#047857' };
export const LEVEL_TEXT: Record<PasswordStrengthLevel, string> = { VERY_WEAK: 'text-red-700', WEAK: 'text-orange-700', FAIR: 'text-amber-700', STRONG: 'text-green-700', VERY_STRONG: 'text-emerald-800' };
export const RISK_COLOR: Record<RiskLevel, string> = { critical: '#dc2626', high: '#ea580c', moderate: '#d97706', low: '#047857' };

const DEBOUNCE_MS = 110;

/** `value`, once it has stopped changing for `ms` (0: at once). */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return ms === 0 ? value : settled;
}

const iconButton = 'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-500 outline-none transition-colors hover:bg-violet-50 hover:text-ink focus-visible:ring-2 focus-visible:ring-violet-600 disabled:pointer-events-none disabled:opacity-30';
const chip = 'inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-medium text-slate-700 ring-1 ring-hairline outline-none transition-colors hover:text-ink hover:ring-violet-300 focus-visible:ring-2 focus-visible:ring-violet-600';

export function PasswordLab({ intro }: { intro: React.ReactNode }) {
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [engine, setEngine] = useState<Zxcvbn | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false);

  // The engine (code + dictionaries, a few hundred KB) is fetched once the page is idle, or at the first focus: never with the input.
  const ensureEngine = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    loadEngine('interactive').then((e) => setEngine(() => e), () => { loading.current = false; setFailed(true); });
  }, []);
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(ensureEngine, { timeout: 2500 }); return () => w.cancelIdleCallback?.(id); }
    const t = window.setTimeout(ensureEngine, 1500);
    return () => window.clearTimeout(t);
  }, [ensureEngine]);
  // Leaving the page empties the tester, so a page restored from the back-forward cache never shows the previous input.
  useEffect(() => {
    const wipe = () => { setPassword(''); setVisible(false); if (inputRef.current) inputRef.current.value = ''; };
    window.addEventListener('pagehide', wipe);
    return () => window.removeEventListener('pagehide', wipe);
  }, []);

  const normalized = normalizeForAnalysis(password);
  // The estimate is recomputed when typing pauses (DEBOUNCE_MS), never for every key: the field stays fluid on modest devices.
  const deferred = useDeferredValue(useDebounced(normalized, normalized === '' ? 0 : DEBOUNCE_MS));
  const analysis: PasswordAnalysis | null = useMemo(() => {
    if (!engine || !deferred) return null;
    try { return analyzePassword(deferred, toEstimate(engine(deferred.slice(0, MAX_ANALYSED_LENGTH)))); } catch { return null; }
  }, [engine, deferred]);
  const stale = deferred !== normalized;
  const nonLatin = useMemo(() => NON_LATIN.test(deferred), [deferred]);
  const state: 'empty' | 'loading' | 'failed' | 'ready' = password === '' ? 'empty' : failed && !engine ? 'failed' : analysis ? 'ready' : 'loading';

  const put = (value: string, reveal = false) => { ensureEngine(); setPassword(value); if (reveal) setVisible(true); };
  const clear = () => { setPassword(''); setVisible(false); inputRef.current?.focus(); };
  const restart = useCallback(() => { setPassword(''); setVisible(false); inputRef.current?.focus({ preventScroll: true }); inputRef.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, []);

  const level = state === 'ready' ? analysis!.level : null;
  const fast = analysis?.scenarios.find((s) => s.scenario.id === 'offline-fast');

  return (
    <>
      {/* ============ The instrument, in the first screen ============ */}
      <section aria-labelledby="hero-titre" className="relative">
        <div className="mx-auto grid max-w-[78rem] items-start gap-8 px-5 pb-16 pt-6 sm:px-8 sm:pt-10 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-14 lg:pb-20 lg:pt-16">
          <div className="min-w-0 lg:pt-6">{intro}</div>

          <div data-hero-in="lab" className="min-w-0 rounded-[26px] bg-white p-5 ring-1 ring-hairline shadow-[0_40px_80px_-56px_rgba(30,27,75,0.45)] sm:p-8">
            <label htmlFor={fieldId} className="hm-eyebrow text-slate-500">Mot de passe à tester</label>
            <div className="mt-3 flex items-center gap-1 rounded-2xl border-2 border-ink/10 bg-paper pl-4 pr-1.5 transition-colors focus-within:border-violet-500 focus-within:bg-white">
              <input
                ref={inputRef}
                id={fieldId}
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={(e) => put(e.target.value)}
                onFocus={ensureEngine}
                maxLength={MAX_ANALYSED_LENGTH}
                placeholder="Tapez ou collez un mot de passe"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="done"
                data-1p-ignore
                data-lpignore="true"
                data-bwignore="true"
                data-form-type="other"
                aria-describedby={`${fieldId}-privacy`}
                className="h-16 min-w-0 flex-1 bg-transparent font-mono text-[1.15rem] tracking-[0.02em] text-ink outline-none placeholder:font-sans placeholder:text-[1rem] placeholder:tracking-normal placeholder:text-slate-400 sm:text-[1.3rem]"
              />
              <button type="button" onClick={clear} disabled={password === ''} aria-label="Effacer le mot de passe" title="Effacer" className={iconButton}><Eraser size={20} aria-hidden /></button>
              <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} title={visible ? 'Masquer' : 'Afficher'} className={iconButton}>{visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}</button>
            </div>
            <p id={`${fieldId}-privacy`} className="mt-3 flex items-start gap-2 text-[13.5px] leading-5 text-slate-600">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
              <span>Analysé dans votre navigateur : votre mot de passe n’est ni envoyé, ni enregistré. <a href="#confidentialite" className="hm-link">Le vérifier</a></span>
            </p>

            {/* Reading: the level, in words, then the ruler that places it. */}
            <div className={`mt-7 border-t border-hairline pt-6 transition-opacity ${stale ? 'opacity-70' : ''}`}>
              <div className="flex items-end justify-between gap-4">
                <div aria-live="polite" aria-atomic="true">
                  <p className="hm-eyebrow text-slate-500">Robustesse</p>
                  <p className={`mt-1 text-[2rem] font-semibold leading-none tracking-[-0.04em] sm:text-[2.4rem] ${level ? LEVEL_TEXT[level] : 'text-slate-300'}`}>
                    {level ? LEVEL_LABEL[level] : state === 'loading' ? 'Analyse…' : state === 'failed' ? 'Indisponible' : 'En attente'}
                  </p>
                </div>
                {analysis && state === 'ready' && <p className="pb-1 text-right font-mono text-[12px] leading-4 text-slate-500">≈ {formatMagnitude(analysis.guessesLog10)}<span className="block">essais estimés</span></p>}
              </div>
              <p className="mt-3 min-h-[2.75rem] text-[15px] leading-[1.4rem] text-slate-600">
                {state === 'ready' ? LEVEL_SENTENCE[level!]
                  : state === 'loading' ? (engine ? 'Analyse en cours…' : 'Chargement du moteur d’analyse, une seule fois.')
                  : state === 'failed' ? 'Le moteur d’analyse n’a pas pu se charger. Rechargez la page.'
                  : 'Le résultat s’affiche au fil de la frappe. Rien ne quitte cette page.'}
              </p>
              <StrengthRuler analysis={state === 'ready' ? analysis : null} />
              {analysis && state === 'ready' && isCappedByLength(analysis) && (
                <p className="mt-3 flex items-start gap-2 text-[13px] leading-5 text-slate-600"><Info size={15} aria-hidden className="mt-0.5 shrink-0 text-violet-700" />Plafonné à « {LEVEL_LABEL[analysis.level]} » : sous {analysis.length < 8 ? 8 : 12} caractères, le testeur ne donne jamais plus, quelle que soit la composition.</p>
              )}
            </div>

            {/* The headline time: the worst case of the three scenarios, named as such. */}
            <div className={`mt-6 rounded-2xl bg-ink px-5 py-5 text-white transition-opacity sm:px-6 ${stale ? 'opacity-80' : ''}`}>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-mist">Pourrait être deviné en</p>
              <p className="mt-1.5 text-[1.9rem] font-semibold leading-none tracking-[-0.035em] sm:text-[2.2rem]">{fast && state === 'ready' ? fast.duration.label : '—'}</p>
              <p className="mt-1.5 min-h-5 text-[14px] text-white/75">{fast && state === 'ready' ? fast.duration.detail : ''}</p>
              <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] leading-5 text-mist">
                <span>Pire de nos trois scénarios : base volée, procédé rapide. Une hypothèse, pas une prédiction.</span>
                <a href="#resultat" className="hm-link hm-link--light inline-flex items-center gap-1">Les trois scénarios <ArrowDown size={13} aria-hidden /></a>
              </p>
            </div>

            <div className="mt-6">
              <p className="text-[13px] text-slate-500">Pas d’idée ? Essayez un exemple fictif :</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_EXAMPLES.map((ex) => <button key={ex.label} type="button" onClick={() => put(ex.value, true)} className={chip}>{ex.label}</button>)}
                <button type="button" onClick={() => put(generatePassword(), true)} className={`${chip} bg-violet-50 text-violet-900 ring-violet-200`}><Dices size={15} aria-hidden />Aléatoire, 16 caractères</button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ The detail ============ */}
      <section id="resultat" aria-labelledby="resultat-titre" className="scroll-mt-28 bg-white">
        <div className="mx-auto max-w-[78rem] px-5 py-16 sm:px-8 lg:py-20">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="hm-eyebrow text-slate-500"><span className="text-violet-700">—</span> Votre résultat en détail</p>
              <h2 id="resultat-titre" className="mt-4 max-w-[22ch] text-[clamp(1.8rem,3.2vw,2.7rem)] font-semibold leading-[1.05] tracking-[-0.04em]">Le même mot de passe, trois scénarios d’attaque.</h2>
            </div>
            <p className="max-w-[46ch] text-[15px] leading-6 text-slate-600">Il ne résiste pas le même temps sur la page de connexion d’un service et sur une base de mots de passe volée. Plus la barre est longue, plus il tient.</p>
          </div>

          <ScenarioLanes analysis={state === 'ready' ? analysis : null} stale={stale} />

          {state === 'ready' && analysis ? (
            <Diagnosis analysis={analysis} nonLatin={nonLatin} onRestart={restart} stale={stale} />
          ) : (
            <p className="mt-10 rounded-2xl bg-paper px-5 py-4 text-[15px] leading-6 text-slate-600 ring-1 ring-hairline">
              Saisissez un mot de passe plus haut : vous verrez ici ses points faibles, ce qui le protège et ce qui pourrait l’améliorer.
            </p>
          )}
        </div>
      </section>
    </>
  );
}

/** One ruler, five zones: the zones are the engine's level thresholds, the needle the estimate. Colour never carries the level alone. */
const StrengthRuler = memo(function StrengthRuler({ analysis }: { analysis: PasswordAnalysis | null }) {
  const level = analysis?.level ?? null;
  const index = level ? STRENGTH_ORDER.indexOf(level) : -1;
  const p = analysis ? needlePercent(analysis.guessesLog10, analysis.level) : 0;
  return (
    <div role="meter" aria-label="Niveau de robustesse" aria-valuemin={1} aria-valuemax={5} aria-valuenow={index + 1 || undefined} aria-valuetext={level ? LEVEL_LABEL[level] : 'Aucun mot de passe analysé'} className="mt-5">
      <div className="relative pt-3">
        <div className="grid grid-cols-5 gap-[3px]">
          {STRENGTH_ORDER.map((step, i) => (
            <span key={step} data-zone className="h-3 rounded-[3px] transition-opacity duration-300" style={{ background: ZONE_COLOR[step], opacity: index < 0 ? 0.14 : i <= index ? 0.95 : 0.14 }} />
          ))}
        </div>
        {/* graduation */}
        <div aria-hidden className="mt-1 flex justify-between px-[1px]">{Array.from({ length: 21 }, (_, i) => <span key={i} className={`w-px bg-ink/25 ${i % 4 === 0 ? 'h-2' : 'h-1'}`} />)}</div>
        <span aria-hidden className={`absolute top-0 h-[1.85rem] w-[3px] -translate-x-1/2 rounded-full bg-ink transition-[left,opacity] duration-500 ease-out motion-reduce:transition-none ${analysis ? 'opacity-100' : 'opacity-0'}`} style={{ left: `${p}%` }}>
          <span className="absolute -top-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-ink" />
        </span>
      </div>
      <ul aria-hidden className="mt-1.5 grid grid-cols-5 gap-[3px] text-[11.5px] font-medium">
        {STRENGTH_ORDER.map((step, i) => <li key={step} className={`truncate text-center ${i === index ? 'text-ink' : 'text-slate-400'} ${i !== 0 && i !== 4 && i !== index ? 'max-sm:invisible' : ''}`}>{LEVEL_LABEL[step]}</li>)}
      </ul>
    </div>
  );
});

/** The three scenarios on one time scale, so the gap between them is seen, not read. */
export const ScenarioLanes = memo(function ScenarioLanes({ analysis, stale = false }: { analysis: PasswordAnalysis | null; stale?: boolean }) {
  return (
    <div className={`mt-10 rounded-[22px] bg-paper p-5 ring-1 ring-hairline transition-opacity sm:p-8 ${stale ? 'opacity-75' : ''}`}>
      <div aria-hidden className="relative ml-0 hidden h-6 lg:ml-[17rem] lg:mr-[12.5rem] lg:block">
        {TIME_TICKS.map((t) => <span key={t.label} className="absolute top-0 -translate-x-1/2 whitespace-nowrap font-mono text-[11px] text-slate-500" style={{ left: `${timePercent(t.log10)}%` }}>{t.short}</span>)}
      </div>
      <ul className="divide-y divide-hairline">
        {SCENARIO_ORDER.map((id) => {
          const scenario = ATTACK_SCENARIOS.find((s) => s.id === id)!;
          const r = analysis?.scenarios.find((s) => s.scenario.id === id);
          const p = r ? timePercent(r.secondsLog10) : 0;
          const color = r ? RISK_COLOR[r.risk] : '#cbd5e1';
          return (
            <li key={id} data-lane className="grid gap-3 py-5 first:pt-2 last:pb-1 lg:grid-cols-[16rem_minmax(0,1fr)_11.5rem] lg:items-center lg:gap-8">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-violet-700">{SCENARIO_COPY[id].family}</p>
                <p className="mt-1 font-semibold tracking-[-0.01em]">{SCENARIO_COPY[id].short}</p>
                <p className="mt-1 text-[12.5px] leading-[1.1rem] text-slate-500">{scenario.hypothesis.replace(/^Hypothèse : /, '')}</p>
              </div>
              <div aria-hidden className="relative h-3">
                <span className="absolute inset-0 rounded-full bg-white ring-1 ring-hairline" />
                {TIME_TICKS.map((t) => <span key={t.label} className="absolute top-0 h-full w-px bg-ink/10" style={{ left: `${timePercent(t.log10)}%` }} />)}
                <span className="absolute inset-y-0 left-0 rounded-full transition-[width,background-color] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${p}%`, background: color }} />
                {r && <span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow transition-[left] duration-500 ease-out motion-reduce:transition-none" style={{ left: `${p}%`, background: color }} />}
              </div>
              <div className="lg:text-right">
                <p className="text-[1.15rem] font-semibold leading-tight tracking-[-0.02em]">{r ? r.duration.label : '—'}</p>
                <p className="text-[13px] text-slate-500">{r ? r.duration.detail : 'En attente d’un mot de passe'}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[12.5px] leading-5 text-slate-500">Échelle logarithmique : chaque graduation multiplie la durée. Les vitesses sont des hypothèses, détaillées dans la méthode plus bas.</p>
    </div>
  );
});

const Diagnosis = memo(function Diagnosis({ analysis, nonLatin, onRestart, stale }: { analysis: PasswordAnalysis; nonLatin: boolean; onRestart: () => void; stale: boolean }) {
  const weaknesses = weaknessesOf(analysis.findings, analysis.length);
  const strengths = strengthsOf(analysis.findings, analysis.length);
  return (
    <div className={`transition-opacity ${stale ? 'opacity-75' : ''}`}>
      <div className="mt-12 grid gap-px overflow-hidden rounded-[22px] bg-hairline ring-1 ring-hairline lg:grid-cols-3">
        <section aria-labelledby="faibles-titre" className="bg-white p-6 sm:p-7">
          <h3 id="faibles-titre" className="flex items-center gap-2 text-[1.05rem] font-semibold"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-red-600" />Points faibles détectés</h3>
          {weaknesses.length === 0 ? (
            <p className="mt-4 text-[14.5px] leading-6 text-slate-600">Aucun motif prévisible détecté par le moteur.</p>
          ) : (
            <ul className="mt-4 space-y-4">
              {weaknesses.map((w) => (
                <li key={w.id}>
                  <p className="flex gap-2 font-medium leading-6 text-ink"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0 text-red-600" />{w.detected}</p>
                  <p className="mt-0.5 pl-6 text-[14px] leading-[1.35rem] text-slate-600">{w.why}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="forts-titre" className="bg-white p-6 sm:p-7">
          <h3 id="forts-titre" className="flex items-center gap-2 text-[1.05rem] font-semibold"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-emerald-600" />Points positifs</h3>
          {strengths.length === 0 ? (
            <p className="mt-4 text-[14.5px] leading-6 text-slate-600">Rien de notable : ni la longueur, ni la construction ne le protègent pour l’instant.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {strengths.map((s) => <li key={s.id} className="flex gap-2 text-[14.5px] leading-6 text-slate-700"><Check size={16} aria-hidden className="mt-1 shrink-0 text-emerald-700" />{s.text}</li>)}
            </ul>
          )}
        </section>
        <section aria-labelledby="ameliorer-titre" className="bg-white p-6 sm:p-7">
          <h3 id="ameliorer-titre" className="flex items-center gap-2 text-[1.05rem] font-semibold"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-violet-600" />Ce qui pourrait être amélioré</h3>
          <ol className="mt-4 space-y-4">
            {analysis.advice.map((a, i) => (
              <li key={a.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
                <span className="font-mono text-[12px] leading-6 text-violet-700">0{i + 1}</span>
                <span>
                  <span className="block font-medium leading-6 text-ink">{a.title}</span>
                  <span className="mt-0.5 block text-[14px] leading-[1.35rem] text-slate-600">{a.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="space-y-3">
          {STRENGTH_ORDER.indexOf(analysis.level) >= 2 && <p className="flex items-start gap-2 text-[14px] leading-6 text-slate-600"><Info size={16} aria-hidden className="mt-1 shrink-0 text-violet-700" />{LEVEL_CAVEAT}</p>}
          {nonLatin && <p className="flex items-start gap-2 text-[14px] leading-6 text-amber-900"><Info size={16} aria-hidden className="mt-1 shrink-0" />Ce mot de passe contient des lettres d’une autre écriture. Le moteur ne connaît que les mots français et anglais : ce niveau est probablement optimiste.</p>}
          <details className="group rounded-2xl bg-paper ring-1 ring-hairline">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 text-[14.5px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-violet-600 rounded-2xl">
              Les chiffres du calcul
              <span aria-hidden className="font-mono text-[12px] text-slate-500 group-open:hidden">Afficher</span>
              <span aria-hidden className="hidden font-mono text-[12px] text-slate-500 group-open:inline">Masquer</span>
            </summary>
            <dl className="grid gap-x-8 gap-y-4 px-5 pb-5 text-[14px] sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-slate-500">Tentatives estimées</dt><dd className="mt-0.5 font-semibold">≈ {formatMagnitude(analysis.guessesLog10)}</dd><dd className="text-[12.5px] leading-[1.1rem] text-slate-500">ce qu’un attaquant avisé essaierait avant de le trouver</dd></div>
              <div><dt className="text-slate-500">Imprévisibilité estimée</dt><dd className="mt-0.5 font-semibold">≈ {Math.round(analysis.entropyBits)} bits</dd><dd className="text-[12.5px] leading-[1.1rem] text-slate-500">dérivée de l’estimation, pas une entropie mesurée</dd></div>
              <div><dt className="text-slate-500">Combinaisons à l’aveugle</dt><dd className="mt-0.5 font-semibold">≈ {formatMagnitude(analysis.theoreticalLog10)}</dd><dd className="text-[12.5px] leading-[1.1rem] text-slate-500">toutes les suites de cette longueur sur cet alphabet</dd></div>
              <div><dt className="text-slate-500">Longueur</dt><dd className="mt-0.5 font-semibold">{analysis.length} caractère{analysis.length > 1 ? 's' : ''}</dd><dd className="text-[12.5px] leading-[1.1rem] text-slate-500">un emoji ou une lettre accentuée compte pour un</dd></div>
            </dl>
          </details>
        </div>
        <button type="button" onClick={onRestart} className="hm-btn hm-btn-outline whitespace-nowrap"><RotateCcw size={16} aria-hidden />Tester un autre mot de passe</button>
      </div>
    </div>
  );
});
