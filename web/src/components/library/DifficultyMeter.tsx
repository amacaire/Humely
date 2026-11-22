'use client';

import { useT } from '../../lib/i18n';
import type { LibraryDifficulty } from '../../lib/learning-types';
import { DIFFICULTY } from './library-meta';

/** A scenario's difficulty, quietly: four bars filled up to its level and its name in words (never colour alone, and no tinted pill competing with the template itself). */
export function DifficultyMeter({ level, className = '' }: { level: LibraryDifficulty; className?: string }) {
  const t = useT();
  const { label, dots } = DIFFICULTY[level];
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium text-slate-700 dark:text-slate-300 ${className}`}>
      <span aria-hidden className="flex items-end gap-0.5">
        {[0, 1, 2, 3].map((i) => <span key={i} className={`w-1 rounded-sm ${i < dots ? 'bg-violet-500' : 'bg-slate-200 dark:bg-slate-700'}`} style={{ height: 6 + i * 2.5 }} />)}
      </span>
      <span><span className="sr-only">{t('Difficulté :')} </span>{t(label)}</span>
    </span>
  );
}
