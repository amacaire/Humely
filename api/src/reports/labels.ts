// French labels of the vocabulary the reports share (scenario categories and difficulty, delays). Pure.

export const DIFFICULTY_LABELS: Record<string, string> = { EASY: 'facile', MEDIUM: 'moyenne', HARD: 'élevée', EXPERT: 'experte' };

export const CATEGORY_LABELS: Record<string, string> = {
  GENERAL: 'Général', IT: 'Informatique', MICROSOFT_365: 'Microsoft 365', FINANCE: 'Finance', RH: 'Ressources humaines', DIRECTION: 'Direction',
  LIVRAISON: 'Livraison', FACTURATION: 'Facturation', COLLABORATION: 'Collaboration', URGENCY: 'Urgence', SOCIAL_ENGINEERING: 'Ingénierie sociale',
};

export const difficultyLabel = (value: string | null | undefined) => (value ? DIFFICULTY_LABELS[value] ?? value.toLowerCase() : null);

export function categoryLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return CATEGORY_LABELS[value] ?? `${value.charAt(0)}${value.slice(1).toLowerCase().replace(/_/g, ' ')}`;
}

/** "moins d'une minute", "12 minutes", "3 h 10", "2 jours" — the delay between a send and a reaction. */
export function delayLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return '—';
  if (minutes < 1) return 'moins d’une minute';
  if (minutes < 60) return `${Math.round(minutes)} minute${Math.round(minutes) > 1 ? 's' : ''}`;
  if (minutes < 1440) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes - h * 60);
    return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
  }
  const d = Math.round(minutes / 1440);
  return `${d} jour${d > 1 ? 's' : ''}`;
}
