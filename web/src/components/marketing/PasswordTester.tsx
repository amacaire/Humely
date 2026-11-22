'use client';

import { AlertTriangle, CheckCircle2, Dices, Eraser, Eye, EyeOff, Info, Loader2, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { BreachChecker, type BreachState } from '../../lib/password-health/breach-checker';
import { HIBP_ATTRIBUTION_URL } from '../../lib/password-health/hibp/hibp-password.constants';
import { loadEngine, MAX_ANALYSED_LENGTH, toEstimate, type Zxcvbn } from '../../lib/password-health/strength/password-strength.service';
import { STRENGTH_ORDER, type PasswordStrengthLevel } from '../../lib/password-health/strength/password-strength.types';
import { analyzePassword, LEVEL_LABEL, type Findings, type PasswordAnalysis } from '../../lib/password-simulator/analysis';
import { compositionOf, normalizeForAnalysis } from '../../lib/password-simulator/composition';
import { generatePassword } from '../../lib/password-simulator/generator';
import { DISCLAIMER } from '../../lib/password-simulator/time';

/**
 * The free password tester of the public site. Everything happens in this page: the password is read from the field, handed to pure functions and
 * to the local zxcvbn-ts engine, and goes nowhere else. There is no form, no field name, no request carrying it, no storage, no analytics event.
 * The only network call is the optional leak check, which sends the first 5 characters of a SHA-1 fingerprint to Have I Been Pwned (never the
 * password, never the full fingerprint) and compares the answer here. The sentences shown to the visitor describe exactly that.
 */

const LEVEL_STYLE: Record<PasswordStrengthLevel, { bar: string; text: string }> = {
  VERY_WEAK: { bar: 'bg-red-500', text: 'text-red-700' },
  WEAK: { bar: 'bg-orange-500', text: 'text-orange-700' },
  FAIR: { bar: 'bg-amber-500', text: 'text-amber-700' },
  STRONG: { bar: 'bg-lime-600', text: 'text-lime-800' },
  VERY_STRONG: { bar: 'bg-emerald-600', text: 'text-emerald-700' },
};

const LEVEL_SENTENCE: Record<PasswordStrengthLevel, string> = {
  VERY_WEAK: 'Un pirate le trouve presque immédiatement.',
  WEAK: 'Il résiste mal : un pirate équipé le trouve rapidement.',
  FAIR: 'Correct face à une attaque limitée, fragile si la base d’un service est volée.',
  STRONG: 'Solide face à la plupart des attaques. Un peu plus long, il serait hors d’atteinte.',
  VERY_STRONG: 'Il résiste, même si la base d’un service est volée et mal protégée.',
};

/** Public, made-up examples. They go into the field only when the visitor clicks one. */
const EXAMPLES = [
  { label: 'Une suite classique', value: '123456' },
  { label: 'Mot courant + chiffres', value: 'azerty123' },
  { label: 'Mot + année + symbole', value: 'Bonjour2026!' },
  { label: 'Aléatoire, 14 caractères', value: 'V7#mQ9!pL2@xR8' },
  { label: 'Phrase de 5 mots', value: 'Tulipe-Garage-Rivière-Fanfare-Citron' },
];

function weaknessesOf(f: Findings): string[] {
  const out: string[] = [];
  if (f.commonPassword) out.push('Il figure parmi les mots de passe les plus utilisés.');
  if (f.knownExpression) out.push('C’est une expression que tout le monde connaît.');
  if (f.sequence) out.push('Il contient une suite logique (123, abc…).');
  if (f.keyboard) out.push('Il suit des touches voisines du clavier (azerty, qwerty…).');
  if (f.repeat) out.push('Des caractères ou des blocs se répètent.');
  if (f.date) out.push('Il contient une date ou une année, parmi les premières idées essayées.');
  if (f.dictionaryWord && !(f.passphraseWords !== null && f.passphraseWords >= 4)) out.push('Il repose sur un mot du dictionnaire.');
  if (f.personalName) out.push('Il contient un prénom ou un nom courant.');
  if (f.substitution) out.push('Il utilise une substitution classique (a → @, o → 0…), que les logiciels de piratage connaissent.');
  return out;
}

/** A letter that is not Latin: the engine's dictionaries are French and English only. */
const NON_LATIN = /(?!\p{Script=Latin})\p{L}/u;

const iconButton = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-30';
const chip = 'inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 motion-reduce:transition-none';

export function PasswordTester() {
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [checkLeaks, setCheckLeaks] = useState(true);
  const [engine, setEngine] = useState<Zxcvbn | null>(null);
  const [engineFailed, setEngineFailed] = useState(false);
  const [breach, setBreach] = useState<BreachState>({ status: 'idle' });
  const checker = useMemo(() => new BreachChecker(setBreach), []);
  const loading = useRef(false);

  // Nothing is requested before the visitor touches the field: the dictionaries (several hundred KB) stay out of the page until then.
  const ensureEngine = () => {
    if (engine || loading.current) return;
    loading.current = true;
    loadEngine('full').then((e) => setEngine(() => e), () => { loading.current = false; setEngineFailed(true); });
  };
  useEffect(() => () => checker.dispose(), [checker]);

  const normalized = normalizeForAnalysis(password);
  const deferred = useDeferredValue(normalized);
  const analysis: PasswordAnalysis | null = useMemo(() => {
    if (!engine || !deferred) return null;
    try { return analyzePassword(deferred, toEstimate(engine(deferred.slice(0, MAX_ANALYSED_LENGTH)))); } catch { return null; }
  }, [engine, deferred]);
  const composition = useMemo(() => compositionOf(deferred), [deferred]);
  const stale = deferred !== normalized;

  const change = (value: string, { reveal = false, immediate = false } = {}) => {
    ensureEngine();
    setPassword(value);
    if (reveal) setVisible(true);
    checker.schedule(normalizeForAnalysis(value), { enabled: checkLeaks, immediate });
  };
  const clear = () => { setPassword(''); checker.reset(); inputRef.current?.focus(); };
  const toggleLeaks = (on: boolean) => {
    setCheckLeaks(on);
    checker.schedule(normalized, { enabled: on, immediate: true });
  };

  const found = breach.status === 'found';
  const level: PasswordStrengthLevel | null = found ? 'VERY_WEAK' : analysis ? analysis.level : null;
  const levelIndex = level ? STRENGTH_ORDER.indexOf(level) : -1;
  const style = level ? LEVEL_STYLE[level] : null;
  const offlineFast = analysis?.scenarios.find((s) => s.scenario.id === 'offline-fast');
  const weaknesses = analysis ? weaknessesOf(analysis.findings) : [];
  const state = password === '' ? 'empty' : engineFailed ? 'failed' : analysis ? 'ready' : 'loading';

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-950">
        <ShieldCheck size={18} aria-hidden className="mt-0.5 shrink-0 text-emerald-700" />
        <span>
          <strong>Votre mot de passe est analysé directement dans votre navigateur. Il n’est jamais transmis à nos serveurs.</strong>{' '}
          Seule la vérification des fuites contacte un service tiers, <a href={HIBP_ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">Have I Been Pwned</a> : elle n’envoie que les 5 premiers caractères d’une empreinte, jamais le mot de passe. Par prudence, testez de préférence un mot de passe construit comme le vôtre plutôt que celui d’un compte sensible.
        </span>
      </p>

      <section aria-label="Saisie du mot de passe" className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <label htmlFor={fieldId} className="block text-base font-semibold text-slate-900">Entrez un mot de passe</label>
        <div className="mt-3 flex items-center gap-1 rounded-2xl border border-slate-300 bg-white pl-4 pr-1.5 focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-100">
          <input
            ref={inputRef}
            id={fieldId}
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={(e) => change(e.target.value)}
            onFocus={ensureEngine}
            maxLength={MAX_ANALYSED_LENGTH}
            placeholder="Saisissez ou collez un mot de passe"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            data-bwignore="true"
            data-form-type="other"
            className="min-h-14 min-w-0 flex-1 bg-transparent font-mono text-base text-slate-900 outline-none placeholder:font-sans placeholder:text-slate-400"
          />
          <button type="button" onClick={clear} disabled={password === ''} aria-label="Effacer le mot de passe" title="Effacer" className={iconButton}><Eraser size={19} aria-hidden /></button>
          <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} title={visible ? 'Masquer' : 'Afficher'} className={iconButton}>{visible ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}</button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => change(generatePassword(), { reveal: true, immediate: true })} className={`${chip} gap-1.5 border-indigo-200 bg-indigo-50 text-indigo-800`}><Dices size={14} aria-hidden />Générer un mot de passe aléatoire</button>
          <span className="text-xs text-slate-500">ou essayez :</span>
          {EXAMPLES.map((ex) => <button key={ex.label} type="button" onClick={() => change(ex.value, { reveal: true, immediate: true })} className={chip}>{ex.label}</button>)}
        </div>

        <label className="mt-5 flex min-h-9 cursor-pointer items-start gap-3 text-sm text-slate-600">
          <input type="checkbox" checked={checkLeaks} onChange={(e) => toggleLeaks(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-indigo-600" />
          <span>Vérifier aussi les fuites connues auprès de Have I Been Pwned <span className="text-slate-500">(envoie 5 caractères d’une empreinte, rien d’autre)</span></span>
        </label>

        {/* Strength */}
        <div className="mt-7 border-t border-slate-100 pt-6" aria-busy={state === 'loading'}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Robustesse</h3>
            <p aria-live="polite" className={`text-base font-bold ${style ? style.text : 'text-slate-400'}`}>
              {level ? (found ? 'Compromis' : LEVEL_LABEL[level]) : state === 'loading' ? 'Analyse…' : 'En attente'}
            </p>
          </div>
          <div role="meter" aria-label="Niveau de robustesse" aria-valuemin={0} aria-valuemax={5} aria-valuenow={levelIndex + 1} aria-valuetext={level ? (found ? 'Compromis' : LEVEL_LABEL[level]) : 'Aucun mot de passe analysé'} className="mt-3 grid grid-cols-5 gap-1.5">
            {STRENGTH_ORDER.map((step, i) => (
              <span key={step} className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                <span className={`block h-full w-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none ${style ? style.bar : ''} ${i <= levelIndex ? 'scale-x-100' : 'scale-x-0'}`} />
              </span>
            ))}
          </div>
          <ul aria-hidden className="mt-1.5 hidden grid-cols-5 gap-1.5 text-[11px] font-medium text-slate-500 sm:grid">
            {STRENGTH_ORDER.map((step) => <li key={step} className="truncate text-center">{LEVEL_LABEL[step]}</li>)}
          </ul>
          <p className="mt-3 min-h-6 text-sm leading-6 text-slate-600">
            {state === 'failed' ? 'Le moteur d’analyse n’a pas pu se charger. Rechargez la page.'
              : found ? 'Ce mot de passe figure dans des fuites connues : quelle que soit sa forme, il ne doit plus être utilisé.'
              : level ? LEVEL_SENTENCE[level]
              : 'Saisissez un mot de passe : le résultat s’affiche ici, au fil de la frappe.'}
          </p>
          {analysis && NON_LATIN.test(deferred) && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 ring-1 ring-amber-200"><Info size={14} aria-hidden className="mt-0.5 shrink-0" />Ce mot de passe contient des lettres d’une autre écriture. Le moteur ne connaît que les mots français et anglais : il ne peut pas repérer un mot courant d’une autre langue, et ce niveau est donc probablement optimiste.</p>
          )}
        </div>

        {/* Time */}
        <div className={`mt-5 rounded-2xl bg-slate-900 px-5 py-6 text-white transition-opacity motion-reduce:transition-none sm:px-8 ${stale ? 'opacity-70' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">Ce mot de passe pourrait être découvert en</p>
          <p className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{offlineFast && !found ? offlineFast.duration.label : found ? 'Aussitôt' : '≈ —'}</p>
          <p className="mt-1 min-h-6 text-sm text-slate-300">{offlineFast && !found ? offlineFast.duration.detail : found ? 'Il figure déjà dans les listes qu’un pirate essaie en premier.' : ''}</p>
          <p className="mt-4 text-xs leading-5 text-slate-400">
            Scénario : la base d’un service est volée et les mots de passe y sont protégés par un procédé rapide, sans aucune limite d’essais. C’est un cas défavorable, pas une prédiction.
            {' '}Les autres scénarios sont détaillés plus bas.
          </p>
        </div>
      </section>

      {/* Leaks + composition */}
      <div className="grid gap-5 md:grid-cols-2">
        <section aria-labelledby={`${fieldId}-leaks`} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 id={`${fieldId}-leaks`} className="text-sm font-semibold text-slate-900">Fuite connue <span className="font-normal text-slate-500">(haveibeenpwned.com)</span></h3>
          <div aria-live="polite" className="mt-3 text-sm leading-6">
            {!checkLeaks && <p className="text-slate-600">Vérification désactivée.</p>}
            {checkLeaks && breach.status === 'idle' && <p className="text-slate-600">{password === '' ? '—' : 'La vérification démarre à partir de 4 caractères.'}</p>}
            {checkLeaks && breach.status === 'checking' && <p className="flex items-center gap-2 text-slate-600"><Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />Vérification en cours…</p>}
            {breach.status === 'found' && (
              <p className="flex items-start gap-2 font-medium text-red-800"><TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" />
                <span>Retrouvé {breach.count.toLocaleString('fr-FR')} fois dans des fuites de données connues. Ne l’utilisez plus, nulle part.</span></p>
            )}
            {breach.status === 'clean' && (
              <div className="space-y-2">
                <p className="flex items-start gap-2 font-medium text-emerald-800"><CheckCircle2 size={18} aria-hidden className="mt-0.5 shrink-0" />Aucune occurrence trouvée dans les fuites connues.</p>
                <p className="text-slate-600">Ce n’est pas une garantie : un mot de passe peut être faible sans avoir jamais fuité, et la base ne recense que les fuites rendues publiques.</p>
              </div>
            )}
            {breach.status === 'unavailable' && (
              <div className="space-y-2">
                <p className="flex items-start gap-2 font-medium text-amber-800"><AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0" />Vérification momentanément indisponible. Le reste de l’analyse n’en dépend pas.</p>
                <button type="button" onClick={() => checker.retry()} className={`${chip} gap-1.5`}><RefreshCw size={13} aria-hidden />Réessayer</button>
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby={`${fieldId}-compo`} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h3 id={`${fieldId}-compo`} className="text-sm font-semibold text-slate-900">Composition</h3>
          <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3 text-sm">
            {([['Longueur', composition.length], ['Majuscules', composition.uppercase], ['Minuscules', composition.lowercase], ['Chiffres', composition.digits], ['Symboles', composition.symbols], ['Uniques', composition.unique]] as const).map(([label, value]) => (
              <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5 text-xl font-bold tabular-nums text-slate-900">{value}</dd></div>
            ))}
          </dl>
          <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><Info size={14} aria-hidden className="mt-0.5 shrink-0" />Ces chiffres sont informatifs. Ils ne mesurent pas la robustesse : ce qui compte, c’est la longueur et l’imprévisibilité.</p>
        </section>
      </div>

      {/* Weaknesses + recommendations */}
      {analysis && (
        <div className={`grid items-start gap-5 transition-opacity motion-reduce:transition-none md:grid-cols-2 ${stale ? 'opacity-70' : ''}`}>
          <section aria-labelledby={`${fieldId}-weak`} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 id={`${fieldId}-weak`} className="text-sm font-semibold text-slate-900">Points faibles détectés</h3>
            {weaknesses.length === 0
              ? <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-emerald-800"><CheckCircle2 size={18} aria-hidden className="mt-0.5 shrink-0" />Aucun motif prévisible détecté : ni mot courant, ni suite, ni date, ni répétition.</p>
              : <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-700">{weaknesses.map((w) => <li key={w} className="flex items-start gap-2"><AlertTriangle size={16} aria-hidden className="mt-1 shrink-0 text-amber-600" />{w}</li>)}</ul>}
          </section>
          <section aria-labelledby={`${fieldId}-advice`} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h3 id={`${fieldId}-advice`} className="text-sm font-semibold text-slate-900">Recommandations</h3>
            <ol className="mt-3 space-y-3 text-sm leading-6">
              {(found ? [{ id: 'breach', title: 'Changez-le partout où vous l’utilisez', text: 'Un mot de passe déjà publié est essayé en premier par les pirates. Remplacez-le sur chaque service où il sert, par un mot de passe unique.' }] : []).concat(analysis.advice.map(({ id, title, text }) => ({ id, title, text }))).slice(0, 5).map((a) => (
                <li key={a.id}><p className="font-semibold text-slate-900">{a.title}</p><p className="text-slate-600">{a.text}</p></li>
              ))}
            </ol>
          </section>
        </div>
      )}

      {/* Scenarios */}
      {analysis && (
        <section aria-labelledby={`${fieldId}-scenarios`} className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-opacity motion-reduce:transition-none sm:p-6 ${stale ? 'opacity-70' : ''}`}>
          <h3 id={`${fieldId}-scenarios`} className="text-sm font-semibold text-slate-900">Selon le type d’attaque</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">Une attaque sur la page de connexion d’un service et une attaque sur une base volée n’ont rien de comparable : elles sont présentées séparément.</p>
          {([['En ligne : sur la page de connexion', 'online'], ['Hors ligne : sur une base de mots de passe volée', 'offline']] as const).map(([title, family]) => (
            <div key={family} className="mt-4">
              <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-700">{title}</h4>
              <ul className="mt-2 divide-y divide-slate-100">
                {analysis.scenarios.filter((r) => (family === 'online') === (r.scenario.id === 'online')).map((r) => (
                  <li key={r.scenario.id} className="py-3 sm:grid sm:grid-cols-[1fr_auto] sm:items-baseline sm:gap-6">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.scenario.label}</p>
                      <p className="text-xs leading-5 text-slate-500">{r.scenario.hypothesis}</p>
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900 sm:mt-0 sm:text-right">{r.duration.label}<span className="block text-xs font-normal text-slate-500">{r.duration.detail}</span></p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mt-4 text-xs leading-5 text-slate-500">{DISCLAIMER}</p>
        </section>
      )}

      <p className="text-xs leading-5 text-slate-500">
        Estimations fondées sur zxcvbn (algorithme open source créé par Dropbox, avec des dictionnaires français et anglais) et sur des hypothèses pédagogiques. Elles sont indicatives : elles ne prouvent pas qu’un mot de passe est inviolable et ne tiennent pas lieu de politique de sécurité.
      </p>
    </div>
  );
}
