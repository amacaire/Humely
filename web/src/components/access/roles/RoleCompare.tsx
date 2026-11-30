'use client';

import { Check, Eye, Minus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { type Level, type PermissionCategory } from '../../../lib/access';
import { compareRoles, levelWord, type CompareColumn } from '../../../lib/access-diff';
import { useT } from '../../../lib/i18n';
import { panel } from '../../ui/button-styles';
import { categoryIcon } from '../kit/category-icons';

const LEVEL_ICON: Record<Level, typeof Check> = { manage: Check, view: Eye, custom: SlidersHorizontal, none: Minus };
const LEVEL_STYLE: Record<Level, string> = {
  manage: 'font-semibold text-slate-950 dark:text-slate-100',
  view: 'text-slate-700 dark:text-slate-300',
  custom: 'text-amber-800 dark:text-amber-300',
  none: 'text-slate-500 dark:text-slate-400',
};

function Cell({ level }: { level: Level }) {
  const Icon = LEVEL_ICON[level];
  return <span className={`inline-flex items-center gap-1.5 text-sm ${LEVEL_STYLE[level]}`}><Icon size={14} aria-hidden />{levelWord(level)}</span>;
}

/**
 * Every role side by side, module by module — the way to see what separates « Administrateur » from « Analyste », or from a role of your own, at a glance.
 * Each cell is read from the permission catalogue (Aucun / Consulter / Gérer, or Sur mesure when a module is only partly granted): nothing is summarised by hand.
 * On a phone, where columns do not fit, one role is picked and listed module by module.
 */
export function RoleCompare({ catalog, columns }: { catalog: PermissionCategory[]; columns: CompareColumn[] }) {
  const t = useT();
  const rows = compareRoles(catalog, columns);
  const [picked, setPicked] = useState(columns[0]?.id ?? '');
  const pickedIndex = Math.max(0, columns.findIndex((c) => c.id === picked));

  return (
    <div className={`${panel} overflow-hidden`}>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('Comparaison des rôles, module par module')}</caption>
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40">
              <th scope="col" className="sticky left-0 bg-slate-50/70 px-5 py-3 text-left text-xs font-semibold text-slate-600 dark:bg-slate-800/40 dark:text-slate-300">{t('Module')}</th>
              {columns.map((column) => <th key={column.id} scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-800 dark:text-slate-100">{column.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((row) => {
              const Icon = categoryIcon(row.key);
              return (
                <tr key={row.key}>
                  <th scope="row" className="sticky left-0 bg-white px-5 py-3 text-left font-medium text-slate-900 dark:bg-slate-900 dark:text-slate-100"><span className="inline-flex items-center gap-2.5"><Icon size={16} aria-hidden className="text-slate-500 dark:text-slate-400" />{t(row.label)}</span></th>
                  {row.levels.map((level, index) => <td key={columns[index].id} className="px-4 py-3"><Cell level={level} /></td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="md:hidden">
        <div className="border-b border-slate-100 p-4 dark:border-slate-800">
          <label htmlFor="compare-role" className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Rôle à afficher')}</label>
          <select id="compare-role" value={picked} onChange={(e) => setPicked(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            {columns.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
          </select>
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row) => {
            const Icon = categoryIcon(row.key);
            return <li key={row.key} className="flex items-center justify-between gap-3 px-4 py-3"><span className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-900 dark:text-slate-100"><Icon size={16} aria-hidden className="text-slate-500 dark:text-slate-400" />{t(row.label)}</span><Cell level={row.levels[pickedIndex]} /></li>;
          })}
        </ul>
      </div>

      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">{t('Gérer : tous les droits du module · Consulter : lecture seule · Sur mesure : une partie des droits du module · Les droits de facturation et de suppression de l’organisation sont réservés au rôle Propriétaire.')}</p>
    </div>
  );
}
