import type { EmployeeFacts } from './types';

export type BadgeTier = 'BASE' | 'BRONZE' | 'ARGENT' | 'OR' | 'PLATINE';
export type BadgeCategory = 'VIGILANCE' | 'PROGRESSION' | 'FORMATION' | 'CONSTANCE' | 'DIFFICULTE' | 'SPECIALISATION' | 'RARE';
export type BadgeRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY';

export type NumericFact = Exclude<{ [K in keyof EmployeeFacts]: EmployeeFacts[K] extends number ? K : never }[keyof EmployeeFacts], never>;

/** Extensible criteria. Thresholds: one value = single badge; four values = Bronze/Argent/Or/Platine. */
export type BadgeCriteria =
  | { kind: 'FACT'; fact: NumericFact; thresholds: number[] }
  | { kind: 'CATEGORY_MASTERY'; category: string; threshold: number }
  | { kind: 'ALL'; of: BadgeCriteria[] };

export interface BadgeDef {
  slug: string;
  name: string;
  description: string;
  /** What to do to earn it, shown while locked (the badge name stays hidden for secret ones). */
  hint: string;
  icon: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
  criteria: BadgeCriteria;
  xpReward: number;
  sortOrder: number;
  /** Rare surprise badges stay "???" until unlocked. */
  secret?: boolean;
}

const TIER_ORDER: BadgeTier[] = ['BRONZE', 'ARGENT', 'OR', 'PLATINE'];
export const tierLabel: Record<BadgeTier, string> = { BASE: '', BRONZE: 'Bronze', ARGENT: 'Argent', OR: 'Or', PLATINE: 'Platine' };

export function tiersFor(thresholdsLength: number): BadgeTier[] {
  return thresholdsLength <= 1 ? ['BASE'] : TIER_ORDER.slice(0, thresholdsLength);
}

export interface BadgeEvaluation {
  /** Tiers currently earned, lowest first. */
  earned: BadgeTier[];
  /** Progress toward the next tier (or the only one). `target` = 0 when everything is earned. */
  value: number;
  target: number;
  percent: number;
  complete: boolean;
}

function evalLeaf(criteria: Exclude<BadgeCriteria, { kind: 'ALL' }>, facts: EmployeeFacts): { value: number; thresholds: number[] } {
  if (criteria.kind === 'FACT') return { value: facts[criteria.fact] as number, thresholds: criteria.thresholds };
  return { value: facts.categorySuccesses[criteria.category] ?? 0, thresholds: [criteria.threshold] };
}

export function evaluateBadge(def: Pick<BadgeDef, 'criteria'>, facts: EmployeeFacts): BadgeEvaluation {
  const criteria = def.criteria;
  if (criteria.kind === 'ALL') {
    const parts = criteria.of.map((c) => evaluateBadge({ criteria: c }, facts));
    const complete = parts.every((p) => p.complete);
    const percent = Math.round(parts.reduce((s, p) => s + p.percent, 0) / Math.max(1, parts.length));
    const open = parts.find((p) => !p.complete);
    return { earned: complete ? ['BASE'] : [], value: open?.value ?? 0, target: open?.target ?? 0, percent: complete ? 100 : percent, complete };
  }
  const { value, thresholds } = evalLeaf(criteria, facts);
  const tiers = tiersFor(thresholds.length);
  const earned = tiers.filter((_, i) => value >= thresholds[i]);
  const nextIndex = earned.length;
  const complete = nextIndex >= thresholds.length;
  const target = complete ? 0 : thresholds[nextIndex];
  const previous = nextIndex > 0 ? thresholds[nextIndex - 1] : 0;
  const percent = complete ? 100 : Math.max(0, Math.min(99, Math.floor(((value - previous) / (target - previous)) * 100)));
  return { earned, value, target, percent, complete };
}

const fact = (f: NumericFact, ...thresholds: number[]): BadgeCriteria => ({ kind: 'FACT', fact: f, thresholds });
const mastery = (category: string): BadgeCriteria => ({ kind: 'CATEGORY_MASTERY', category, threshold: 3 });

/**
 * Seed catalogue (persisted in `gamification_badges` by the seed service; never hard-coded in the front).
 * Anti-farming is structural: difficulty floors are in the facts (MEDIUM+ for mastery, HARD for hunter badges),
 * counts are per distinct simulation, and none of the criteria can be met by opening a page.
 */
export const BADGE_CATALOG: BadgeDef[] = [
  { slug: 'oeil-de-lynx', name: 'Œil de lynx', description: 'Vous avez signalé vos premiers messages suspects.', hint: 'Signalez 3 messages suspects.', icon: 'eye', category: 'VIGILANCE', rarity: 'COMMON', criteria: fact('reported', 3), xpReward: 20, sortOrder: 10 },
  { slug: 'radar-active', name: 'Radar activé', description: 'Votre vigilance devient un réflexe régulier.', hint: 'Signalez 5, 15, 30 puis 60 messages suspects.', icon: 'radar', category: 'VIGILANCE', rarity: 'UNCOMMON', criteria: fact('reported', 5, 15, 30, 60), xpReward: 30, sortOrder: 20 },
  { slug: 'detecteur-expert', name: 'Détecteur expert', description: 'Vous repérez même les scénarios les plus soignés.', hint: 'Signalez 3 simulations de difficulté élevée.', icon: 'crosshair', category: 'VIGILANCE', rarity: 'RARE', criteria: fact('reportedHard', 3), xpReward: 60, sortOrder: 30 },
  { slug: 'serie-5', name: 'Série de 5', description: 'Cinq bons réflexes consécutifs : ils deviennent une habitude.', hint: 'Gérez 5 simulations de suite avec le bon réflexe.', icon: 'flame', category: 'VIGILANCE', rarity: 'UNCOMMON', criteria: fact('streakBest', 5), xpReward: 40, sortOrder: 40 },

  { slug: 'retour-en-force', name: 'Retour en force', description: 'Vous avez rebondi et signalé le message suivant : c’est exactement le but.', hint: 'Signalez une simulation après une précédente difficulté.', icon: 'rotate-ccw', category: 'PROGRESSION', rarity: 'UNCOMMON', criteria: fact('comebacks', 1), xpReward: 40, sortOrder: 110 },
  { slug: 'deuxieme-chance', name: 'Deuxième chance', description: 'Vous avez mis une formation en pratique et ça a marché.', hint: 'Réussissez une simulation après une formation.', icon: 'repeat', category: 'PROGRESSION', rarity: 'UNCOMMON', criteria: fact('retestSuccesses', 1), xpReward: 40, sortOrder: 120 },
  { slug: 'en-progression', name: 'En progression', description: 'Vos apprentissages se traduisent en actes, de façon répétée.', hint: 'Mettez en pratique 3 formations.', icon: 'trending-up', category: 'PROGRESSION', rarity: 'RARE', criteria: fact('retestSuccesses', 3), xpReward: 60, sortOrder: 130 },

  { slug: 'eleve-assidu', name: 'Élève assidu', description: 'Vous prenez le temps de vous former.', hint: 'Terminez 3 formations.', icon: 'graduation-cap', category: 'FORMATION', rarity: 'COMMON', criteria: fact('trainings', 3), xpReward: 20, sortOrder: 210 },
  { slug: 'curieux', name: 'Curieux', description: 'Vous transformez chaque simulation en apprentissage.', hint: 'Terminez 3 parcours d’apprentissage après une simulation.', icon: 'lightbulb', category: 'FORMATION', rarity: 'COMMON', criteria: fact('learnings', 3), xpReward: 20, sortOrder: 220 },
  { slug: 'esprit-critique', name: 'Esprit critique', description: 'Des quiz maîtrisés avec brio.', hint: 'Obtenez au moins 90 % à 3 quiz.', icon: 'brain', category: 'FORMATION', rarity: 'UNCOMMON', criteria: fact('quizzesHigh', 3), xpReward: 40, sortOrder: 230 },
  { slug: 'formation-express', name: 'Formation express', description: 'Un premier pas vers la culture cyber.', hint: 'Terminez votre première formation.', icon: 'zap', category: 'FORMATION', rarity: 'COMMON', criteria: { kind: 'ALL', of: [fact('trainings', 1)] }, xpReward: 10, sortOrder: 240 },

  { slug: 'serie-3', name: 'Série de 3', description: 'Trois bons réflexes d’affilée.', hint: 'Gérez 3 simulations de suite avec le bon réflexe.', icon: 'flame', category: 'CONSTANCE', rarity: 'COMMON', criteria: fact('streakBest', 3), xpReward: 20, sortOrder: 310 },
  { slug: 'serie-7', name: 'Série de 7', description: 'La constance fait la différence.', hint: 'Gérez 7 simulations de suite avec le bon réflexe.', icon: 'flame', category: 'CONSTANCE', rarity: 'RARE', criteria: fact('streakBest', 7), xpReward: 60, sortOrder: 320 },
  { slug: 'actif-30', name: 'Engagé sur la durée', description: 'Vous êtes actif tout au long de l’année.', hint: 'Soyez actif 30 jours différents.', icon: 'calendar-check', category: 'CONSTANCE', rarity: 'RARE', criteria: fact('activeDays', 30), xpReward: 60, sortOrder: 330 },

  { slug: 'chasseur-de-pieges', name: 'Chasseur de pièges', description: 'Les scénarios difficiles ne vous font pas peur.', hint: 'Réussissez 3 simulations de difficulté élevée.', icon: 'target', category: 'DIFFICULTE', rarity: 'RARE', criteria: fact('successesHard', 3), xpReward: 60, sortOrder: 410 },
  { slug: 'cameleon', name: 'Caméléon', description: 'Vous reconnaissez les pièges quel que soit leur déguisement.', hint: 'Réussissez des simulations dans 4 familles différentes.', icon: 'palette', category: 'DIFFICULTE', rarity: 'UNCOMMON', criteria: fact('distinctCategories', 4), xpReward: 40, sortOrder: 420 },
  { slug: 'expert-social-engineering', name: 'Expert Social Engineering', description: 'Vous décelez les manipulations sous toutes leurs formes.', hint: 'Réussissez 6 familles de scénarios dont un scénario difficile.', icon: 'venetian-mask', category: 'DIFFICULTE', rarity: 'LEGENDARY', criteria: { kind: 'ALL', of: [fact('distinctCategories', 6), fact('successesHard', 1)] }, xpReward: 120, sortOrder: 430 },

  { slug: 'email-guardian', name: 'Email Guardian', description: 'Spécialiste des messages de collaboration.', hint: 'Réussissez 3 scénarios « Collaboration » de difficulté moyenne ou plus.', icon: 'mail-check', category: 'SPECIALISATION', rarity: 'UNCOMMON', criteria: mastery('Collaboration'), xpReward: 40, sortOrder: 510 },
  { slug: 'identity-guardian', name: 'Identity Guardian', description: 'Spécialiste des faux portails de connexion.', hint: 'Réussissez 3 scénarios « Identité » de difficulté moyenne ou plus.', icon: 'key-round', category: 'SPECIALISATION', rarity: 'UNCOMMON', criteria: mastery('Identity'), xpReward: 40, sortOrder: 520 },
  { slug: 'finance-guardian', name: 'Finance Guardian', description: 'Spécialiste des fausses factures et demandes de virement.', hint: 'Réussissez 3 scénarios « Finance » de difficulté moyenne ou plus.', icon: 'banknote', category: 'SPECIALISATION', rarity: 'UNCOMMON', criteria: mastery('Finance'), xpReward: 40, sortOrder: 530 },
  { slug: 'hr-guardian', name: 'HR Guardian', description: 'Spécialiste des faux messages RH.', hint: 'Réussissez 3 scénarios « RH » de difficulté moyenne ou plus.', icon: 'users', category: 'SPECIALISATION', rarity: 'UNCOMMON', criteria: mastery('HR'), xpReward: 40, sortOrder: 540 },
  { slug: 'cloud-guardian', name: 'Cloud Guardian', description: 'Spécialiste des faux partages et alertes cloud.', hint: 'Réussissez 3 scénarios « Cloud » de difficulté moyenne ou plus.', icon: 'cloud', category: 'SPECIALISATION', rarity: 'UNCOMMON', criteria: mastery('Cloud'), xpReward: 40, sortOrder: 550 },
  { slug: 'document-guardian', name: 'Document Guardian', description: 'Spécialiste des documents piégés.', hint: 'Réussissez 3 scénarios « Documents » de difficulté moyenne ou plus.', icon: 'file-check', category: 'SPECIALISATION', rarity: 'UNCOMMON', criteria: mastery('Documents'), xpReward: 40, sortOrder: 560 },

  { slug: 'cyber-guardian', name: 'Cyber Guardian', description: 'Le plus haut niveau de la Cyber League.', hint: 'Atteignez le niveau 7.', icon: 'crown', category: 'RARE', rarity: 'LEGENDARY', criteria: fact('level', 7), xpReward: 250, sortOrder: 610 },
  { slug: 'human-firewall', name: 'Human Firewall', description: 'Une barrière humaine efficace et constante.', hint: 'Signalez 30 messages et gardez une série de 10.', icon: 'shield-check', category: 'RARE', rarity: 'LEGENDARY', criteria: { kind: 'ALL', of: [fact('reported', 30), fact('streakBest', 10)] }, xpReward: 200, sortOrder: 620, secret: true },
  { slug: 'vigilance-absolue', name: 'Vigilance absolue', description: 'Un sans-faute remarquable sur des scénarios variés.', hint: 'Enchaînez 15 bons réflexes sur au moins 5 familles de scénarios.', icon: 'sparkles', category: 'RARE', rarity: 'LEGENDARY', criteria: { kind: 'ALL', of: [fact('streakBest', 15), fact('distinctCategories', 5)] }, xpReward: 200, sortOrder: 630, secret: true },
];

export const BADGE_CATEGORY_LABELS: Record<BadgeCategory, string> = {
  VIGILANCE: 'Vigilance', PROGRESSION: 'Progression', FORMATION: 'Formation', CONSTANCE: 'Constance', DIFFICULTE: 'Difficulté', SPECIALISATION: 'Spécialisations', RARE: 'Badges rares',
};

export interface BadgeUnlock { slug: string; tier: BadgeTier }

/** Which (badge, tier) pairs are earned but not yet recorded. Idempotent: pass what is already unlocked. */
export function newUnlocks(defs: Pick<BadgeDef, 'slug' | 'criteria'>[], facts: EmployeeFacts, already: Set<string>): BadgeUnlock[] {
  const out: BadgeUnlock[] = [];
  for (const def of defs) {
    for (const tier of evaluateBadge(def, facts).earned) {
      if (!already.has(`${def.slug}:${tier}`)) out.push({ slug: def.slug, tier });
    }
  }
  return out;
}
