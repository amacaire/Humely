'use client';

import { Building2, FileSpreadsheet, UserCheck, UsersRound } from 'lucide-react';
import { tx, useT } from '../../../lib/i18n';
import { IMPORT_COLUMNS } from '../../../lib/employee-import-template';
import { MAX_ROWS } from '../../../lib/employee-import-flow';

const RULES = [
  { icon: UserCheck, title: tx('Les personnes déjà présentes'), text: tx('Elles ne sont jamais recréées, remplacées ni supprimées. Seul leur département peut être mis à jour, et les groupes du fichier leur sont ajoutés.') },
  { icon: Building2, title: tx('Le département'), text: tx('Il range automatiquement la personne dans le groupe automatique du même nom : ces groupes suivent le département.') },
  { icon: UsersRound, title: tx('Plusieurs groupes'), text: tx('Séparez-les par le caractère | , par exemple Équipe A | Site Lyon. Un groupe qui n’existe pas est signalé et ignoré : créez-le d’abord dans Groupes.') },
  { icon: FileSpreadsheet, title: tx('Le fichier'), text: tx('Jusqu’à {max} lignes. Gardez la première ligne, celle des noms de colonnes, telle quelle. Séparateur virgule ou point-virgule.') },
];

/**
 * What goes in the file, said so that nobody needs to know what a CSV is: one line per column (its name, whether it is required, what to write,
 * an example), then the four rules that change what happens. Always visible, light, and below the action: it helps, it does not compete with it.
 */
export function ColumnGuide() {
  const t = useT();
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section aria-labelledby="import-columns">
        <h3 id="import-columns" className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Que mettre dans chaque colonne ?')}</h3>
        <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">{t('Une ligne par personne. Seule l’adresse e-mail est indispensable.')}</p>
        <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-700 dark:border-slate-700">
          {IMPORT_COLUMNS.map((column) => (
            <li key={column.name} className="grid gap-x-4 gap-y-1 py-3.5 sm:grid-cols-[150px_minmax(0,1fr)]">
              <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1.5">
                <code className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[13px] font-semibold text-slate-900 dark:bg-slate-800 dark:text-slate-100">{column.name}</code>
                <span className={`text-xs font-semibold ${column.required ? 'text-violet-700 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}`}>{column.required ? t('Obligatoire') : t('Facultatif')}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm leading-5 text-slate-700 dark:text-slate-300">{t(column.hint)}</p>
                <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">{t('Exemple :')} <span className="break-all font-mono text-slate-700 dark:text-slate-300">{column.example}</span></p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="import-rules">
        <h3 id="import-rules" className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('À savoir avant d’importer')}</h3>
        <ul className="mt-4 space-y-4">
          {RULES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Icon size={16} /></span>
              <div className="min-w-0"><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t(title)}</p><p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t(text, { max: MAX_ROWS })}</p></div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
