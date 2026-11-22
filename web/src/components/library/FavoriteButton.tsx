"use client";

import { Star } from 'lucide-react';
import { useT } from '../../lib/i18n';

/**
 * The bookmark of a template: a star that is always visible (not only on hover — a phone has no hover), filled and amber once saved, with the state announced (`aria-pressed`) and said in
 * the label. 40 px to touch, 32 px to see. `overlay` puts it on a white disc so it reads over any preview.
 */
export function FavoriteButton({ name, favorite, onToggle, overlay = false }: { name: string; favorite: boolean; onToggle: () => void; overlay?: boolean }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      aria-pressed={favorite}
      aria-label={favorite ? t('Retirer « {name} » des favoris', { name }) : t('Ajouter « {name} » aux favoris', { name })}
      title={favorite ? t('Retirer des favoris') : t('Ajouter aux favoris')}
      className="group/fav flex h-10 w-10 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
    >
      <span className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors motion-reduce:transition-none ${overlay ? 'bg-white/95 shadow-sm ring-1 ring-slate-200 dark:bg-slate-900/95 dark:ring-slate-700' : 'ring-1 ring-slate-200 dark:ring-slate-700'} ${favorite ? 'text-amber-500' : 'text-slate-500 group-hover/fav:text-amber-500 dark:text-slate-400'}`}>
        <Star size={16} aria-hidden fill={favorite ? 'currentColor' : 'none'} className={`transition-transform duration-150 motion-reduce:transition-none ${favorite ? 'scale-110' : 'scale-100'}`} />
      </span>
    </button>
  );
}
