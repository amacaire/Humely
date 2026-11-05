// Seven levels. A level is a measure of engagement and progression, never of risk.
export interface LevelDef {
  level: number;
  name: string;
  icon: string;
  threshold: number;
  description: string;
}

export const LEVELS: LevelDef[] = [
  { level: 1, name: 'Initié', icon: 'sprout', threshold: 0, description: 'Vous découvrez les réflexes de base : observer avant d’agir.' },
  { level: 2, name: 'Vigilant', icon: 'eye', threshold: 100, description: 'Vous commencez à repérer les signaux faibles dans vos messages.' },
  { level: 3, name: 'Détecteur', icon: 'radar', threshold: 300, description: 'Vous identifiez et signalez régulièrement les tentatives suspectes.' },
  { level: 4, name: 'Sentinelle', icon: 'shield', threshold: 600, description: 'Vos bons réflexes sont installés et protègent aussi vos collègues.' },
  { level: 5, name: 'Gardien', icon: 'shield-check', threshold: 1000, description: 'Vous maîtrisez plusieurs familles de scénarios, même complexes.' },
  { level: 6, name: 'Défenseur', icon: 'swords', threshold: 1600, description: 'Une référence de vigilance pour votre équipe.' },
  { level: 7, name: 'Cyber Guardian', icon: 'crown', threshold: 2400, description: 'Le plus haut niveau de vigilance et de constance.' },
];

export function levelForXp(xp: number): LevelDef {
  const safe = Math.max(0, Math.floor(xp));
  let current = LEVELS[0];
  for (const level of LEVELS) if (safe >= level.threshold) current = level;
  return current;
}

export interface LevelProgress {
  current: LevelDef;
  next: LevelDef | null;
  xp: number;
  /** XP earned inside the current level and the size of that level (for the bar). */
  into: number;
  span: number;
  percent: number;
  remaining: number;
}

export function levelProgress(xp: number): LevelProgress {
  const safe = Math.max(0, Math.floor(xp));
  const current = levelForXp(safe);
  const next = LEVELS.find((l) => l.level === current.level + 1) ?? null;
  if (!next) return { current, next: null, xp: safe, into: safe - current.threshold, span: 0, percent: 100, remaining: 0 };
  const span = next.threshold - current.threshold;
  const into = safe - current.threshold;
  return { current, next, xp: safe, into, span, percent: Math.min(100, Math.round((into / span) * 100)), remaining: next.threshold - safe };
}
