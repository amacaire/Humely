"use client";

import Link from 'next/link';
import { Check, RefreshCw, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useT } from '../../lib/i18n';
import { Problem, smallButtonClass } from './ui';
import type { RecipientsView, WizardEmployee, WizardGroup } from './wizard-model';

/**
 * Step 2 — who receives the simulation. Groups for the quick way, people for the precise one, both together if needed. The total is exact and always visible: a person
 * who belongs to a chosen group is shown as included (and not counted twice), and the trial's cap is said as soon as it is crossed — not by an error at the last click.
 */
export function StepRecipients({
  employees, groups, loading, failed, onRetry, groupIds, employeeIds, view, limit, issue, onToggleGroup, onToggleEmployee, onSelectEmployees, onClearEmployees,
}: {
  employees: WizardEmployee[];
  groups: WizardGroup[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  groupIds: string[];
  employeeIds: string[];
  view: RecipientsView;
  limit: number | null;
  issue: 'recipients-missing' | 'recipients-over-limit' | null;
  onToggleGroup: (id: string) => void;
  onToggleEmployee: (id: string) => void;
  onSelectEmployees: (ids: string[]) => void;
  onClearEmployees: () => void;
}) {
  const t = useT();
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const visible = useMemo(() => (term ? employees.filter((e) => `${e.firstName} ${e.lastName} ${e.email}`.toLowerCase().includes(term)) : employees), [employees, term]);
  const selectable = visible.filter((e) => !view.viaGroup.has(e.id));
  const allSelected = selectable.length > 0 && selectable.every((e) => employeeIds.includes(e.id));
  const over = limit !== null && view.total > limit;

  const count = view.total === 0 ? t('Aucun destinataire pour l’instant') : t('{count, plural, one {# destinataire} other {# destinataires}}', { count: view.total });

  return (
    <div className="space-y-6">
      {/* The running total stays in view while people are ticked below it: it is the answer to "who will receive this?", and it must never scroll away. */}
      <div className="sticky top-0 z-10 -mx-5 space-y-3 bg-white px-5 pb-1 pt-1 sm:-mx-8 sm:px-8 dark:bg-slate-900">
      <div aria-live="polite" className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
        <p className="flex items-center gap-2.5 text-[15px] font-semibold text-slate-950 dark:text-slate-100"><Users size={17} aria-hidden className="text-slate-400" />{count}</p>
        {limit !== null && (
          <div className="mt-2">
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><div className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${over ? 'bg-rose-500' : 'bg-violet-500'}`} style={{ width: `${Math.min(100, (view.total / limit) * 100)}%` }} /></div>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{t('{count} sur {limit} autorisés pendant l’essai', { count: view.total, limit })}</p>
          </div>
        )}
      </div>
      {issue === 'recipients-missing' && <Problem>{t('Choisissez au moins un groupe ou une personne pour continuer.')}</Problem>}
      {over && <Problem>{t('Pendant l’essai, une campagne compte {limit} destinataires au plus : vous en avez choisi {count}. Retirez {over, plural, one {# personne} other {# personnes}}, ou passez à une offre pour lever cette limite.', { limit, count: view.total, over: view.total - limit })}</Problem>}
      </div>

      {loading ? (
        <p role="status" className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('Chargement de vos collaborateurs…')}</p>
      ) : failed ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200">
          <p>{t('La liste de vos collaborateurs n’a pas pu être chargée.')}</p>
          <button type="button" onClick={onRetry} className={`${smallButtonClass} mt-3 bg-white dark:bg-slate-900`}><RefreshCw size={14} aria-hidden />{t('Réessayer')}</button>
        </div>
      ) : employees.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-700">
          <p className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">{t('Aucun collaborateur actif')}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Ajoutez ou importez vos collaborateurs pour pouvoir leur envoyer une simulation.')}</p>
          <Link href="/employees" target="_blank" className="mt-3 inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Ouvrir la page Employés')}</Link>
        </div>
      ) : (
        <>
          {groups.length > 0 && (
            <div>
              <p id="wizard-groups" className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{t('Par groupe')}</p>
              <p className="mb-3 text-sm leading-5 text-slate-500 dark:text-slate-400">{t('Toutes les personnes actives du groupe reçoivent le message.')}</p>
              <div role="group" aria-labelledby="wizard-groups" className="flex flex-wrap gap-2">
                {groups.map((group) => {
                  const on = groupIds.includes(group.id);
                  const active = view.activeInGroup.get(group.id) ?? 0;
                  return (
                    <button key={group.id} type="button" aria-pressed={on} onClick={() => onToggleGroup(group.id)} className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${on ? 'border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-500/60 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                      {on && <Check size={14} aria-hidden />}
                      {group.name}
                      <span className={on ? 'text-violet-600 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}>{active}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('Par personne')}</p>
                <p className="text-sm leading-5 text-slate-500 dark:text-slate-400">{t('{count, plural, one {# personne choisie à la main} other {# personnes choisies à la main}}', { count: employeeIds.length })}</p>
              </div>
              <div className="flex gap-1 text-sm font-semibold">
                <button type="button" disabled={selectable.length === 0} onClick={() => (allSelected ? onClearEmployees() : onSelectEmployees(selectable.map((e) => e.id)))} className="min-h-9 rounded-lg px-2.5 text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:text-violet-300 dark:hover:bg-violet-500/10">
                  {allSelected ? t('Tout désélectionner') : term ? t('Sélectionner les résultats') : t('Tout sélectionner')}
                </button>
                {employeeIds.length > 0 && !allSelected && <button type="button" onClick={onClearEmployees} className="min-h-9 rounded-lg px-2.5 text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800">{t('Effacer')}</button>}
              </div>
            </div>
            <div className="relative">
              <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Rechercher un nom ou une adresse e-mail')} aria-label={t('Rechercher une personne')} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
            </div>
            <ul className="mt-2 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {visible.map((employee) => {
                const via = view.viaGroup.get(employee.id);
                const checked = Boolean(via) || employeeIds.includes(employee.id);
                return (
                  <li key={employee.id}>
                    <label className={`flex min-h-12 items-center gap-3 px-3.5 py-2 text-sm has-[:focus-visible]:bg-violet-50 dark:has-[:focus-visible]:bg-violet-500/10 ${via ? 'cursor-default' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
                      <input type="checkbox" checked={checked} disabled={Boolean(via)} onChange={() => onToggleEmployee(employee.id)} className="h-4 w-4 shrink-0 accent-violet-600" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-slate-900 dark:text-slate-100">{employee.firstName} {employee.lastName}</span>
                        <span className="block truncate text-slate-500 dark:text-slate-400">{employee.email}</span>
                      </span>
                      {via && <span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{t('via {group}', { group: via })}</span>}
                    </label>
                  </li>
                );
              })}
              {visible.length === 0 && <li className="px-3.5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('Aucun résultat pour cette recherche.')}</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
