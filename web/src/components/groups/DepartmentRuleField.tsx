'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Building2, Check, X } from 'lucide-react';
import { useMemo } from 'react';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { departmentKey } from '../../lib/employee-add';
import { chooseDepartment, initialsOf, type GroupDepartment, type PickerPerson } from '../../lib/group-create';

/**
 * The department an automatic group follows. A field to type in (a department nobody has yet is allowed: the group fills when someone gets it) above the
 * departments that really exist, with how many people each holds; one already followed by a group is shown, not choosable, and says by which. Once a
 * department is chosen, who is in it today is shown for real (the first few people and the count), and what « automatic » means for tomorrow.
 */
export function DepartmentRuleField({ value, onChange, known, loading, error }: { value: string; onChange: (value: string) => void; known: GroupDepartment[]; loading?: boolean; error?: string }) {
  const t = useT();
  const choice = chooseDepartment(value, known);
  const key = departmentKey(value);
  const shown = useMemo(() => (key && choice.kind !== 'free' && choice.kind !== 'taken' ? known.filter((d) => departmentKey(d.department).includes(key)) : known), [known, key, choice.kind]);
  const { data: preview } = useQuery<{ items: PickerPerson[]; total: number }>({
    queryKey: ['picker', 'department-preview', choice.kind === 'free' ? choice.department : ''],
    queryFn: () => apiFetch(`/employees?page=1&limit=5&sort=name&department=${encodeURIComponent(choice.kind === 'free' ? choice.department : '')}`),
    enabled: choice.kind === 'free',
  });

  return (
    <div>
      <label htmlFor="group-department" className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Département suivi par le groupe')}</label>
      <div className="relative mt-2">
        <Building2 size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input id="group-department" data-autofocus value={value} maxLength={255} onChange={(e) => onChange(e.target.value)} autoComplete="off" placeholder={known.length > 0 ? t('Choisir dans la liste ou saisir un département') : t('Ex. Finance')} aria-invalid={Boolean(error)} aria-describedby="group-department-hint" className={`h-11 w-full rounded-xl border bg-white pl-10 pr-10 text-base text-slate-900 outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-slate-500 focus:ring-4 motion-reduce:transition-none sm:text-sm dark:bg-slate-950 dark:text-slate-100 ${error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10' : 'border-slate-200 focus:border-violet-400 focus:ring-violet-500/10 dark:border-slate-700'}`} />
        {value && <button type="button" onClick={() => onChange('')} aria-label={t('Effacer le département')} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:hover:bg-slate-800"><X size={15} aria-hidden /></button>}
      </div>

      {shown.length > 0 && (
        <fieldset className="mt-2">
          <legend className="sr-only">{t('Départements existants')}</legend>
          <ul className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
            {shown.map((d) => {
              const taken = d.group !== null;
              const on = departmentKey(d.department) === key;
              return (
                <li key={d.department} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <label className={`flex min-h-12 items-center gap-3 px-3.5 py-2 text-sm transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-violet-500 motion-reduce:transition-none ${taken ? 'cursor-not-allowed opacity-60' : on ? 'cursor-pointer bg-violet-50/70 dark:bg-violet-500/10' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
                    <input type="radio" name="group-department-choice" checked={on} disabled={taken} onChange={() => onChange(d.department)} className="sr-only" />
                    <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${on ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-300 dark:border-slate-600'}`}>{on && <Check size={12} strokeWidth={3} />}</span>
                    <span className={`min-w-0 flex-1 truncate ${on ? 'font-semibold text-violet-950 dark:text-violet-100' : 'font-medium text-slate-900 dark:text-slate-100'}`}>{d.department}</span>
                    <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{taken ? t('Déjà suivi par « {name} »', { name: d.group!.name }) : t('{count, plural, one {# personne} other {# personnes}}', { count: d.count })}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      <div id="group-department-hint" aria-live="polite" className="mt-2.5 text-[13px] leading-5">
        {error ? <p role="alert" className="flex items-start gap-1.5 font-medium text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden className="mt-0.5 shrink-0" />{error}</p>
          : choice.kind === 'free' ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-slate-700 dark:text-slate-300">
              {preview && preview.items.length > 0 && (
                <span aria-hidden className="flex -space-x-1.5">
                  {preview.items.map((p) => <span key={p.id} className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-violet-600 text-[10px] font-bold text-white dark:border-slate-900 dark:bg-violet-500">{initialsOf(p)}</span>)}
                </span>
              )}
              <span>{t('{people} aujourd’hui, et toutes celles qui rejoindront ce département.', { people: t('{count, plural, one {# personne} other {# personnes}}', { count: choice.count }) })}</span>
            </div>
          )
          : choice.kind === 'new' ? <p className="text-slate-600 dark:text-slate-400">{t('Personne n’a encore ce département : le groupe se remplira dès qu’une fiche, un import ou l’annuaire l’indiquera.')}</p>
          : <p className="text-slate-600 dark:text-slate-400">{loading ? t('Chargement des départements…') : known.length > 0 ? t('Le département se lit sur la fiche de chaque personne.') : t('Le département vient de la fiche de chaque personne, de l’import CSV ou de votre annuaire (Microsoft Entra, Google Workspace).')}</p>}
      </div>
    </div>
  );
}
