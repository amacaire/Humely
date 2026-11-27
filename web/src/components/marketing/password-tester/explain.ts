// What the tester SAYS about a result — pure (no React, no I/O), so every sentence can be tested. Nothing here judges a password: the level, the findings, the times and the
// advice come from the existing engine (lib/password-health + lib/password-simulator); this module only words them, and never contains a piece of the password.

import type { Advice, Findings } from '../../../lib/password-simulator/analysis';
import type { Composition } from '../../../lib/password-simulator/composition';
import type { PasswordStrengthLevel } from '../../../lib/password-health/strength/password-strength.types';

/** One colour per level, with the words next to it: the colour never carries the level alone. Green for strong, a deeper green for very strong. */
export const LEVEL_STYLE: Record<PasswordStrengthLevel, { bar: string; text: string; soft: string; ring: string }> = {
  VERY_WEAK: { bar: 'bg-red-500', text: 'text-red-700', soft: 'bg-red-50', ring: 'ring-red-200' },
  WEAK: { bar: 'bg-orange-500', text: 'text-orange-700', soft: 'bg-orange-50', ring: 'ring-orange-200' },
  FAIR: { bar: 'bg-amber-500', text: 'text-amber-800', soft: 'bg-amber-50', ring: 'ring-amber-200' },
  STRONG: { bar: 'bg-green-500', text: 'text-green-800', soft: 'bg-green-50', ring: 'ring-green-200' },
  VERY_STRONG: { bar: 'bg-emerald-700', text: 'text-emerald-800', soft: 'bg-emerald-50', ring: 'ring-emerald-300' },
};

export const LEVEL_SENTENCE: Record<PasswordStrengthLevel, string> = {
  VERY_WEAK: 'Un pirate le trouve presque immédiatement.',
  WEAK: 'Il résiste mal : un pirate équipé le trouve rapidement.',
  FAIR: 'Correct face à une attaque limitée, fragile si la base d’un service est volée.',
  STRONG: 'Solide face à la plupart des attaques. Un peu plus long, il serait hors d’atteinte.',
  VERY_STRONG: 'Il résiste, même si la base d’un service est volée et mal protégée.',
};

/** What a visitor who is told « strong » must not conclude. Shown with every level from « moyen » up. */
export const LEVEL_CAVEAT = 'Un bon niveau ne prouve pas qu’un mot de passe est sûr : s’il sert sur plusieurs services, ou si un service est piraté, il est exposé quand même.';

export type Weakness = { id: string; detected: string; why: string; fix: string };

/** The finding, the risk it carries, and what to do — never a claim about the visitor: the tool sees a pattern, not a person. */
const WEAKNESS: Record<string, Omit<Weakness, 'id'>> = {
  length: { detected: 'Il est court.', why: 'La longueur est ce qui protège le plus : chaque caractère de plus multiplie le travail d’un pirate.', fix: 'Visez au moins 12 caractères, ou mieux, quatre mots sans rapport entre eux.' },
  common: { detected: 'Il figure parmi les mots de passe les plus utilisés.', why: 'C’est la première liste qu’un pirate essaie : il est trouvé en quelques instants.', fix: 'Choisissez-en un entièrement nouveau, qui ne ressemble pas à celui-ci.' },
  expression: { detected: 'C’est une expression que tout le monde connaît.', why: 'Les proverbes et les phrases célèbres sont dans les listes d’essai des pirates.', fix: 'Assemblez des mots sans lien entre eux plutôt qu’une phrase connue.' },
  sequence: { detected: 'Il contient une suite logique (123, abc…).', why: 'Les suites font partie des premiers motifs testés et allongent peu l’effort.', fix: 'Évitez tout ordre prévisible : mélangez des éléments sans logique.' },
  keyboard: { detected: 'Il suit des touches voisines du clavier (azerty, qwerty…).', why: 'Ces parcours du clavier sont connus des logiciels de piratage.', fix: 'Ne vous appuyez pas sur la disposition du clavier.' },
  repeat: { detected: 'Des caractères ou des blocs se répètent.', why: 'Répéter allonge le mot de passe sans le rendre plus difficile à trouver.', fix: 'Remplacez les répétitions par des éléments différents.' },
  date: { detected: 'Il contient une date ou une année.', why: 'Ce motif est parmi les premières idées essayées. L’outil ne sait pas ce que cette date représente pour vous : il constate seulement qu’elle est prévisible.', fix: 'Retirez les dates et les années.' },
  dictionary: { detected: 'Il repose sur un mot du dictionnaire.', why: 'Un mot courant, même suivi d’un chiffre ou d’un symbole, se devine vite.', fix: 'Assemblez au moins quatre mots simples sans rapport entre eux.' },
  name: { detected: 'Il contient un prénom ou un nom courant.', why: 'Ces noms figurent dans les listes d’essai. L’outil ne connaît pas vos proches : il constate seulement que ce nom est courant.', fix: 'Évitez les prénoms, les noms et tout ce qu’un proche pourrait deviner.' },
  substitution: { detected: 'Il utilise une substitution classique (a → @, o → 0…).', why: 'Les logiciels de piratage connaissent ces astuces depuis longtemps.', fix: 'Ne déguisez pas un mot : remplacez-le par un autre, sans rapport.' },
};

/** The weaknesses found, most serious first. `length` is the number of characters (not the number of bytes). */
export function weaknessesOf(f: Findings, length: number): Weakness[] {
  const ids: string[] = [];
  const passphrase = f.passphraseWords !== null && f.passphraseWords >= 4;
  if (f.commonPassword) ids.push('common');
  if (f.knownExpression) ids.push('expression');
  if (length > 0 && length < 12) ids.push('length');
  if (f.sequence) ids.push('sequence');
  if (f.keyboard) ids.push('keyboard');
  if (f.repeat) ids.push('repeat');
  if (f.date) ids.push('date');
  if (f.dictionaryWord && !passphrase) ids.push('dictionary');
  if (f.personalName) ids.push('name');
  if (f.substitution) ids.push('substitution');
  return ids.map((id) => ({ id, ...WEAKNESS[id] }));
}

/** When a password has leaked, « improve it » is the wrong advice: it must go, everywhere, and be replaced — not touched up. */
export const BREACH_ADVICE: Advice = {
  id: 'breach',
  tone: 'warn',
  title: 'Remplacez-le partout où il sert',
  text: 'Un mot de passe déjà publié est essayé en premier par les pirates, sur tous les services. Créez-en un nouveau, différent pour chaque service et réellement imprévisible : ne vous contentez pas de modifier un caractère ou d’ajouter un chiffre à l’ancien.',
};

export function adviceList(advice: Advice[], found: boolean): Advice[] {
  return (found ? [BREACH_ADVICE, ...advice] : advice).slice(0, 5);
}

/** The seven habits that matter whatever the result, in the order they help most. */
export const GOOD_PRACTICES: Array<{ id: string; title: string; text: string }> = [
  { id: 'length', title: 'Une longueur suffisante', text: '12 caractères au minimum ; une phrase secrète de quelques mots dépasse vite ce seuil.' },
  { id: 'unpredictable', title: 'De l’imprévisible', text: 'Des mots ou des caractères tirés au hasard, pas une idée « astucieuse » : les pirates connaissent les astuces.' },
  { id: 'common', title: 'Pas de mot courant ni de suite', text: 'Évitez les mots du dictionnaire seuls, les suites (123, abc) et les touches voisines du clavier.' },
  { id: 'personal', title: 'Pas d’informations personnelles', text: 'Prénoms, dates, animaux, lieux : un proche ou vos réseaux sociaux les révèlent.' },
  { id: 'unique', title: 'Un mot de passe par service', text: 'S’il est volé sur un service, il ne doit ouvrir aucun autre compte.' },
  { id: 'manager', title: 'Un gestionnaire de mots de passe', text: 'Il crée et retient un secret différent pour chaque service ; vous n’en mémorisez qu’un seul.' },
  { id: 'mfa', title: 'L’authentification multifacteur', text: 'Un second élément (code, application, clé) protège le compte même si le mot de passe fuit.' },
];

export type CompositionShare = { id: 'lower' | 'upper' | 'digits' | 'symbols'; label: string; count: number; percent: number };

/** How the characters split between the four families — information, never a mark. The percentages add up to 100 (largest remainder), or are all 0 for an empty field. */
export function compositionShares(c: Composition): CompositionShare[] {
  const rows = [
    { id: 'lower' as const, label: 'Minuscules', count: c.lowercase },
    { id: 'upper' as const, label: 'Majuscules', count: c.uppercase },
    { id: 'digits' as const, label: 'Chiffres', count: c.digits },
    { id: 'symbols' as const, label: 'Symboles', count: c.symbols },
  ];
  if (c.length === 0) return rows.map((r) => ({ ...r, percent: 0 }));
  const exact = rows.map((r) => (r.count / c.length) * 100);
  const floors = exact.map(Math.floor);
  let missing = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((value, i) => ({ i, rest: value - floors[i] })).sort((a, b) => b.rest - a.rest);
  for (const { i } of order) { if (missing <= 0) break; floors[i] += 1; missing -= 1; }
  return rows.map((r, i) => ({ ...r, percent: floors[i] }));
}
