"use client";

import { ChevronDown, Lock } from 'lucide-react';
import { useState } from 'react';
import { applyLevel, levelOf, levelsFor, type Level, type PermissionCategory } from '../../lib/access';
import { categoryIcon } from './kit/category-icons';
import { tx, useT } from '../../lib/i18n';

const LEVEL_LABEL: Record<Level, string> = { none: tx('Aucun'), view: tx('Consulter'), manage: tx('Gérer'), custom: tx('Sur mesure') };

/**
 * One row per module with a 3-way level (Aucun / Consulter / Gérer) — the everyday decision —
 * and the exact permissions one click away for the rare fine-tuning. Rows that differ from
 * `baseline` (the role's own rights) are marked, so a person's adjustments are visible at a glance
 * instead of being buried among inherited checkboxes. Read-only when `onChange` is absent.
 */
export function AccessLevelMatrix({ catalog, effective, onChange, editable, baseline }: {
  catalog: PermissionCategory[];
  effective: Set<string>;
  onChange?: (next: Set<string>) => void;
  /** Keys the acting person may touch; others are shown but locked. Omit = all editable. */
  editable?: Set<string>;
  baseline?: Set<string>;
}) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
      {catalog.map((category) => {
        const level = levelOf(category, effective);
        const changed = baseline ? category.permissions.some((p) => effective.has(p.key) !== baseline.has(p.key)) : false;
        const locked = editable ? category.permissions.every((p) => !editable.has(p.key)) : false;
        const expanded = open === category.key;
        return (
          <div key={category.key} className="bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <button type="button" onClick={() => setOpen(expanded ? null : category.key)} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                {(() => { const Icon = categoryIcon(category.key); return <Icon size={16} aria-hidden className="shrink-0 text-slate-500 dark:text-slate-400" />; })()}
                <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{t(category.label)}</span>
                {changed && <span className="rounded-full bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{t('Ajusté')}</span>}
                {locked && onChange && <Lock size={12} className="text-slate-400" aria-label={t('Hors de votre propre périmètre')} />}
                <ChevronDown size={14} className={`ml-auto shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {onChange && !locked ? (
                <div role="radiogroup" aria-label={t(category.label)} className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                  {levelsFor(category).map((l) => (
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={level === l}
                      onClick={() => onChange(applyLevel(category, l as Exclude<Level, 'custom'>, effective, editable))}
                      className={`rounded-md px-3 py-1.5 text-[13px] font-semibold transition ${level === l ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-200'}`}
                    >
                      {t(LEVEL_LABEL[l])}
                    </button>
                  ))}
                  {level === 'custom' && <span className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-amber-700 shadow-sm dark:bg-slate-950 dark:text-amber-300">{t(LEVEL_LABEL.custom)}</span>}
                </div>
              ) : (
                <span className={`text-xs font-semibold ${level === 'none' ? 'text-slate-400' : level === 'custom' ? 'text-amber-700 dark:text-amber-300' : 'text-slate-700 dark:text-slate-300'}`}>{t(LEVEL_LABEL[level])}</span>
              )}
            </div>
            {expanded && (
              <ul className="grid gap-1 bg-slate-50/60 px-4 py-3 sm:grid-cols-2 dark:bg-slate-800/40">
                {category.permissions.map((perm) => {
                  const can = !!onChange && (!editable || editable.has(perm.key));
                  return (
                    <li key={perm.key}>
                      <label className={`flex items-center gap-2 rounded-md px-1.5 py-1 text-xs ${can ? 'cursor-pointer text-slate-700 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-900' : 'text-slate-500 dark:text-slate-400'}`}>
                        <input
                          type="checkbox"
                          disabled={!can}
                          checked={effective.has(perm.key)}
                          onChange={() => {
                            const next = new Set(effective);
                            if (next.has(perm.key)) next.delete(perm.key); else next.add(perm.key);
                            onChange?.(next);
                          }}
                          className="h-3.5 w-3.5 accent-violet-600"
                        />
                        {t(perm.label)}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
