import { DIFFICULTY } from './library-meta';
import type { LibraryDifficulty } from '../../lib/learning-types';

/**
 * A scenario's difficulty: a tinted pill with a four-step "signal" gauge and the level's name. The gauge makes the level
 * readable at a glance and comparable across cards (more filled bars = harder); the word keeps it from relying on colour alone.
 */
export function DifficultyBadge({ level, className = '' }: { level: LibraryDifficulty; className?: string }) {
  const difficulty = DIFFICULTY[level];
  return (
    <span title={`Difficulté : ${difficulty.label}`} className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none ${difficulty.chip} ${className}`}>
      <span aria-hidden className="flex h-3 items-end gap-[2px]">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`w-[3px] rounded-full bg-current ${['h-1', 'h-1.5', 'h-2', 'h-3'][i]} ${i < difficulty.dots ? '' : 'opacity-25'}`} />
        ))}
      </span>
      <span><span className="sr-only">Difficulté : </span>{difficulty.label}</span>
    </span>
  );
}
