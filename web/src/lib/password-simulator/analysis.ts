/**
 * What the simulator tells the learner about a password: its strength level, the criteria checked one by one, the three figures that must not be
 * confused (theoretical combinations, estimated guesses, entropy), the time per attack scenario and the advice that fits. Pure: it takes the
 * password and the engine's estimate (lib/password-health/strength) and returns plain data. Nothing here stores, sends or logs the password, and
 * no result contains a piece of it.
 */

import type { PasswordEstimate } from '../password-health/strength/password-strength.service';
import { capByLength } from '../password-health/strength/password-strength.service';
import { STRENGTH_ORDER, type PasswordStrengthLevel } from '../password-health/strength/password-strength.types';
import { charsetOf, poolSizeOf, theoreticalCombinationsLog10, type Charset } from './charset';
import { adjustEstimate } from './models';
import { ATTACK_SCENARIOS, SECONDS_PER_YEAR, scenarioResults, type AttackScenario, type ScenarioResult } from './time';

export const LEVEL_LABEL: Record<PasswordStrengthLevel, string> = { VERY_WEAK: 'Très faible', WEAK: 'Faible', FAIR: 'Moyen', STRONG: 'Fort', VERY_STRONG: 'Très fort' };

/**
 * The level reads the same estimate as the times, so the two can never contradict each other. log10 of the guesses below which each level
 * stops: very weak = found at once even through a slow protection; weak = falls within hours; fair = resists a throttled attack but not a
 * determined one; strong = holds for a while; very strong = holds for at least a year even against the worst case of the scenarios (the
 * fast offline attack), whatever speed that scenario is given.
 */
const FAST_OFFLINE = ATTACK_SCENARIOS.find((s) => s.id === 'offline-fast') ?? ATTACK_SCENARIOS[0];
export const LEVEL_THRESHOLDS_LOG10 = [4, 8, 12, Math.log10(FAST_OFFLINE.guessesPerSecond * SECONDS_PER_YEAR)] as const;

export function levelOf(guessesLog10: number, length: number): PasswordStrengthLevel {
  const index = LEVEL_THRESHOLDS_LOG10.filter((t) => guessesLog10 >= t).length;
  // Same length floor as the rest of the product (password-health): a short secret is never better than "moyen", whatever it is made of.
  return capByLength(STRENGTH_ORDER[index], length);
}

export { charsetOf, poolSizeOf, theoreticalCombinationsLog10, type Charset };

export const bitsOf = (guessesLog10: number) => Math.max(0, guessesLog10 * Math.log2(10));

export type CriterionId = 'length' | 'lower' | 'upper' | 'digit' | 'symbol' | 'sequence' | 'repeat' | 'common' | 'predictable' | 'entropy';
export type Criterion = { id: CriterionId; label: string; ok: boolean; detail: string };

export type Findings = {
  sequence: boolean;
  repeat: boolean;
  keyboard: boolean;
  date: boolean;
  commonPassword: boolean;
  dictionaryWord: boolean;
  personalName: boolean;
  substitution: boolean;
  knownExpression: boolean;
  /** How many words when the password is a sequence of words. */
  passphraseWords: number | null;
};

export function findingsOf(password: string, estimate: PasswordEstimate): Findings {
  const adjusted = adjustEstimate(password, estimate);
  const has = (test: (m: PasswordEstimate['matches'][number]) => boolean) => estimate.matches.some(test);
  const named = (m: PasswordEstimate['matches'][number]) => m.pattern === 'dictionary' && /names/.test(m.dictionaryName ?? '');
  return {
    sequence: has((m) => m.pattern === 'sequence'),
    repeat: has((m) => m.pattern === 'repeat'),
    keyboard: has((m) => m.pattern === 'spatial'),
    date: has((m) => m.pattern === 'date' || m.pattern === 'regex'),
    commonPassword: has((m) => m.pattern === 'dictionary' && (m.dictionaryName ?? '').startsWith('passwords')),
    dictionaryWord: has((m) => m.pattern === 'dictionary' && !(m.dictionaryName ?? '').startsWith('passwords') && !named(m)),
    personalName: has(named),
    substitution: has((m) => m.pattern === 'dictionary' && m.l33t === true),
    knownExpression: adjusted.knownExpression,
    passphraseWords: adjusted.passphraseWords,
  };
}

export type AdviceTone = 'warn' | 'tip' | 'good';
export type Advice = { id: string; tone: AdviceTone; title: string; text: string };

const MANAGER_ADVICE: Advice = {
  id: 'manager',
  tone: 'tip',
  title: 'Faites-vous aider par un gestionnaire de mots de passe',
  text: 'Il retient à votre place un secret différent pour chaque service. Vous n’avez plus qu’une seule phrase de passe à mémoriser, celle qui ouvre son coffre.',
};

/** Advice that fits this password, the most useful first. Never more than five, never a recipe built from the password itself. */
export function adviceFor(f: Findings, length: number, level: PasswordStrengthLevel): Advice[] {
  if (length === 0) return [];
  const out: Advice[] = [];
  const isPassphrase = f.passphraseWords !== null && f.passphraseWords >= 4;
  if (length < 12) out.push({ id: 'length', tone: 'warn', title: 'Allongez-le', text: 'La longueur est ce qui protège le plus. Visez au moins 12 caractères, ou mieux : quatre mots simples mis bout à bout.' });
  if (f.commonPassword || f.knownExpression) out.push({ id: 'common', tone: 'warn', title: 'Évitez les mots de passe et les expressions connus', text: 'Les listes de mots de passe courants, de proverbes et de phrases célèbres sont essayées en tout premier par les pirates.' });
  if (f.dictionaryWord && !isPassphrase) out.push({ id: 'dictionary', tone: 'warn', title: 'Évitez un mot du dictionnaire, même déguisé', text: 'Un mot courant suivi d’un chiffre ou d’un symbole se devine vite. Préférez au moins quatre mots sans lien entre eux.' });
  if (f.personalName) out.push({ id: 'personal', tone: 'warn', title: 'Évitez les informations personnelles', text: 'Prénoms, noms, animaux, lieux ou dates de naissance se retrouvent facilement par un proche ou sur vos réseaux sociaux.' });
  if (f.date) out.push({ id: 'date', tone: 'warn', title: 'Évitez les dates et les années', text: 'Une date de naissance ou une année récente fait partie des premières idées essayées.' });
  if (f.sequence || f.keyboard) out.push({ id: 'sequence', tone: 'warn', title: 'Évitez les suites logiques', text: 'Les suites comme 123 ou abc, et les touches voisines du clavier (azerty, qwerty), sont les premiers motifs testés.' });
  if (f.repeat) out.push({ id: 'repeat', tone: 'warn', title: 'Évitez les répétitions', text: 'Répéter un caractère ou un bloc allonge le mot de passe sans le rendre plus difficile à trouver.' });
  if (f.substitution) out.push({ id: 'substitution', tone: 'warn', title: 'Les substitutions ne trompent personne', text: 'Remplacer un a par @ ou un o par 0 est une astuce que les logiciels de piratage connaissent depuis longtemps.' });
  const weak = level === 'VERY_WEAK' || level === 'WEAK' || level === 'FAIR';
  if (weak && !isPassphrase) out.push({ id: 'passphrase', tone: 'tip', title: 'Privilégiez une phrase secrète longue et imprévisible', text: 'Quatre mots simples sans rapport entre eux sont plus solides et bien plus faciles à retenir qu’un mot court rempli de symboles.' });
  if (isPassphrase && level !== 'VERY_STRONG') out.push({ id: 'add-word', tone: 'tip', title: 'Ajoutez un mot', text: 'Chaque mot de plus multiplie le travail du pirate par des milliers. Un cinquième mot change tout.' });
  if (!weak) out.push({ id: 'good', tone: 'good', title: 'Bien joué, et surtout : ne le réutilisez nulle part ailleurs', text: 'Même solide, un secret volé sur un service sert à ouvrir tous les autres où vous l’utilisez aussi.' });
  out.push(MANAGER_ADVICE);
  return out.slice(0, 5);
}

export type PasswordAnalysis = {
  length: number;
  charset: Charset;
  poolSize: number;
  /** All the combinations of this length over this alphabet (log10): what a blind search would cover. */
  theoreticalLog10: number;
  /** How many guesses an attacker who knows the usual tricks is estimated to need (log10). */
  guessesLog10: number;
  entropyBits: number;
  level: PasswordStrengthLevel;
  /** 0 to 4, for the meter. */
  levelIndex: number;
  criteria: Criterion[];
  findings: Findings;
  scenarios: ScenarioResult[];
  advice: Advice[];
};

export function analyzePassword(password: string, estimate: PasswordEstimate, scenarios?: readonly AttackScenario[]): PasswordAnalysis {
  const length = [...password].length;
  const charset = charsetOf(password);
  const poolSize = poolSizeOf(charset);
  const adjusted = adjustEstimate(password, estimate);
  const guessesLog10 = adjusted.guessesLog10;
  const theoreticalLog10 = theoreticalCombinationsLog10(length, poolSize);
  const entropyBits = bitsOf(guessesLog10);
  const level = levelOf(guessesLog10, length);
  const findings = findingsOf(password, estimate);
  const predictable: string[] = [];
  if (findings.keyboard) predictable.push('touches voisines du clavier');
  if (findings.date) predictable.push('date ou année');
  // Words are what a passphrase is made of: they only count against a password that is not a sequence of at least four of them.
  if (findings.dictionaryWord && !(findings.passphraseWords !== null && findings.passphraseWords >= 4)) predictable.push('mot du dictionnaire');
  if (findings.personalName) predictable.push('prénom ou nom');
  if (findings.substitution) predictable.push('substitution classique (a → @, o → 0…)');
  if (findings.knownExpression) predictable.push('expression connue');

  const criteria: Criterion[] = [
    { id: 'length', label: `${length} caractère${length > 1 ? 's' : ''}`, ok: length >= 12, detail: length >= 12 ? 'Longueur suffisante.' : 'Trop court : visez 12 caractères ou plus.' },
    { id: 'lower', label: 'Lettres minuscules', ok: charset.lower, detail: charset.lower ? 'Présentes.' : 'Absentes.' },
    { id: 'upper', label: 'Lettres majuscules', ok: charset.upper, detail: charset.upper ? 'Présentes.' : 'Absentes.' },
    { id: 'digit', label: 'Chiffres', ok: charset.digit, detail: charset.digit ? 'Présents.' : 'Absents.' },
    { id: 'symbol', label: 'Caractères spéciaux', ok: charset.symbol, detail: charset.symbol ? 'Présents.' : 'Absents.' },
    { id: 'sequence', label: 'Suites simples', ok: !findings.sequence, detail: findings.sequence ? 'Une suite logique est présente (123, abc…).' : 'Aucune suite logique détectée.' },
    { id: 'repeat', label: 'Répétitions', ok: !findings.repeat, detail: findings.repeat ? 'Des caractères ou des blocs se répètent.' : 'Aucune répétition détectée.' },
    { id: 'common', label: 'Mots de passe courants', ok: !findings.commonPassword && !findings.knownExpression, detail: findings.commonPassword ? 'Figure parmi les mots de passe les plus utilisés.' : findings.knownExpression ? 'C’est une expression que tout le monde connaît.' : 'Absent des listes de mots de passe courants.' },
    { id: 'predictable', label: 'Motifs prévisibles', ok: predictable.length === 0, detail: predictable.length ? `Détecté : ${predictable.join(', ')}.` : 'Aucun motif prévisible détecté.' },
    { id: 'entropy', label: `Entropie estimée : ${Math.round(entropyBits)} bits`, ok: entropyBits >= 50, detail: entropyBits >= 50 ? 'Imprévisibilité élevée.' : 'Imprévisibilité insuffisante : visez 50 bits ou plus.' },
  ];

  return {
    length,
    charset,
    poolSize,
    theoreticalLog10,
    guessesLog10,
    entropyBits,
    level,
    levelIndex: STRENGTH_ORDER.indexOf(level),
    criteria,
    findings,
    scenarios: scenarioResults(guessesLog10, scenarios),
    advice: adviceFor(findings, length, level),
  };
}
