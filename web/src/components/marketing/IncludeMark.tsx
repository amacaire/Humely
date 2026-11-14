import { Check, Clock } from 'lucide-react';

/** What is decided but not shipped says so in words, never with the check mark of what is included (docs/commercial/REGISTRE_AFFIRMATIONS_HUMELY.md). */
export const isNotShippedYet = (item: string) => /disponible à la commercialisation|: bientôt\b/i.test(item);

export function IncludeMark({ item, size = 16, className = 'mt-0.5 shrink-0' }: { item: string; size?: number; className?: string }) {
  return isNotShippedYet(item)
    ? <Clock size={size} aria-label="Pas encore disponible" className={`${className} text-slate-400`} />
    : <Check size={size} aria-hidden className={`${className} text-violet-600`} />;
}
