'use client';

/** Public demonstrations: made up for this page, visible to everybody, to be tried and then forgotten. They go into the field only when the visitor clicks one. */
export const EXAMPLES = [
  { label: 'Suite classique', value: '123456', teaches: 'La plus courante au monde' },
  { label: 'Mot + chiffres', value: 'azerty123', teaches: 'Un mot suivi de chiffres' },
  { label: 'Mot + année + symbole', value: 'Bonjour2026!', teaches: 'Semble complexe, reste prévisible' },
  { label: 'Aléatoire, 14 caractères', value: 'V7#mQ9!pL2@xR8', teaches: 'Imprévisible' },
  { label: 'Phrase de 5 mots', value: 'Tulipe-Garage-Rivière-Fanfare-Citron', teaches: 'Longue et facile à retenir' },
] as const;

export function Examples({ onPick, current }: { onPick: (value: string) => void; current: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-900">Comparez des structures</p>
      <p className="mt-0.5 text-xs leading-5 text-slate-600">Des exemples publics, faits pour la démonstration : tout le monde les connaît, ne les utilisez jamais pour un vrai compte.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {EXAMPLES.map((ex) => (
          <li key={ex.label}>
            <button type="button" onClick={() => onPick(ex.value)} aria-pressed={current === ex.value} className={`flex h-full w-full flex-col items-start rounded-xl border px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-indigo-600 motion-reduce:transition-none ${current === ex.value ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40'}`}>
              <span className="text-xs font-semibold text-slate-900">{ex.label}</span>
              <span className="mt-1 w-full truncate font-mono text-[11px] text-slate-600">{ex.value}</span>
              <span className="mt-1 text-[11px] leading-4 text-slate-500">{ex.teaches}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
