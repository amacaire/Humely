"use client";

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { getApiOrigin } from '../../lib/api';
import { activityWords } from '../../lib/employee-learning';
import { displayName, needsCompletion, type Employee } from '../../lib/employee-list';
import { useLocale, useT } from '../../lib/i18n';
import { PasswordStrengthBadge } from '../password-health/PasswordStrengthBadge';
import { EmployeeBadges } from '../gamification/EmployeeBadges';
import { EmployeeLearning } from './EmployeeLearning';
import type { OptionalColumn } from './useEmployeeColumns';

const initials = (e: Pick<Employee, 'firstName' | 'lastName' | 'email'>) => (displayName(e).split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2) || '?').toUpperCase();
const formatDate = (value: string, locale: string) => new Date(value).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const th = 'px-3 py-2.5 text-left text-xs font-medium text-slate-500 dark:text-slate-400';
const checkbox = 'h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-400 disabled:opacity-60 dark:border-slate-600';

export type EmployeeTableProps = {
  employees: Employee[];
  archived: boolean;
  canSelect: boolean;
  selected: Set<string>;
  selectAllMatching: boolean;
  allOnPageSelected: boolean;
  onToggleAll: () => void;
  onToggleOne: (id: string) => void;
  /** Which of the optional columns are on, and whether the training columns exist for this member. */
  columns: Record<OptionalColumn, boolean>;
  hasDepartment: boolean;
  showLearning: boolean;
  showStrength: boolean;
  showBadges: boolean;
  strengthLevels?: Record<string, string>;
  badgeSummaries?: Record<string, ComponentProps<typeof EmployeeBadges>['summary']>;
  onOpen: (employee: Employee) => void;
  renderMenu: (employee: Employee) => React.ReactNode;
  /** Dims the rows while a new page of results is on its way, without replacing them with a skeleton. */
  busy: boolean;
};

/**
 * The people, one row each. Above `md` a table; below, every row becomes a compact card (who, then where they stand) so nothing is cut and no menu is clipped.
 * A row opens the profile (the name is a real link, for keyboards and screen readers); the checkbox and the menu never do.
 */
export function EmployeeTable(props: EmployeeTableProps) {
  const { employees, archived, canSelect, selected, selectAllMatching, allOnPageSelected, onToggleAll, onToggleOne, columns, hasDepartment, showLearning, showStrength, showBadges, strengthLevels, badgeSummaries, onOpen, renderMenu, busy } = props;
  const t = useT();
  const locale = useLocale();
  const learning = showLearning && !archived;
  const showAdded = columns.added || archived;
  return (
    <table aria-busy={busy} className={`block w-full transition-opacity duration-150 motion-reduce:transition-none md:table ${busy ? 'opacity-60' : ''}`}>
      <caption className="sr-only">{t('Liste des employés')}</caption>
      <thead className="hidden md:table-header-group">
        <tr className="border-b border-slate-100 dark:border-slate-800">
          {canSelect && <th scope="col" className="w-10 px-4 py-2.5 md:pl-6">
            <input type="checkbox" checked={selectAllMatching || allOnPageSelected} disabled={selectAllMatching} onChange={onToggleAll} aria-label={t('Sélectionner toutes les personnes de cette page')} className={checkbox} />
          </th>}
          <th scope="col" className={th}>{t('Personne')}</th>
          {hasDepartment && <th scope="col" className={`${th} hidden xl:table-cell`}>{t('Département')}</th>}
          {columns.groups && <th scope="col" className={th}>{t('Groupes')}</th>}
          {columns.jobTitle && <th scope="col" className={`${th} hidden xl:table-cell`}>{t('Fonction')}</th>}
          {columns.company && <th scope="col" className={`${th} hidden xl:table-cell`}>{t('Entreprise')}</th>}
          {learning && <th scope="col" className={th}>{t('Formation')}</th>}
          {learning && <th scope="col" className={`${th} hidden whitespace-nowrap xl:table-cell`} title={t('Dernière activité de formation connue')}>{t('Dernière activité')}</th>}
          {showStrength && <th scope="col" className={`${th} hidden xl:table-cell`}>{t('Mot de passe')}</th>}
          {showBadges && <th scope="col" className={`${th} hidden xl:table-cell`}>{t('Badges')}</th>}
          {showAdded && <th scope="col" className={`${th} hidden whitespace-nowrap xl:table-cell`}>{archived ? t('Parti le') : t('Ajouté le')}</th>}
          <th scope="col" className="w-14 px-3 py-2.5 md:pr-5"><span className="sr-only">{t('Actions')}</span></th>
        </tr>
      </thead>
      <tbody className="block md:table-row-group">
        {employees.map((employee) => {
          const paused = !archived && employee.status === 'INACTIVE';
          const name = displayName(employee);
          const isSelected = selectAllMatching || selected.has(employee.id);
          const profile = archived ? null : `/employees/${employee.id}`;
          return (
            <tr
              key={employee.id}
              onClick={profile ? () => onOpen(employee) : undefined}
              data-selected={isSelected || undefined}
              className={`group flex items-start gap-3 border-b border-slate-100 px-4 py-3.5 transition-colors last:border-b-0 hover:bg-slate-50/80 dark:border-slate-800/80 dark:hover:bg-slate-800/50 md:table-row md:px-0 md:py-0 ${isSelected ? 'bg-violet-50/60 dark:bg-violet-500/10' : ''} ${profile ? 'cursor-pointer' : ''}`}
            >
              {canSelect && (
                <td className="shrink-0 pt-2 md:px-4 md:py-3 md:pl-6 md:pt-3 md:align-middle" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={isSelected} disabled={selectAllMatching} onChange={() => onToggleOne(employee.id)} aria-label={t('Sélectionner {name}', { name })} className={checkbox} />
                </td>
              )}
              <td className="min-w-0 flex-1 md:w-full md:max-w-0 md:px-3 md:py-3 md:align-middle">
                <PersonCell employee={employee} name={name} href={profile} paused={paused} archived={archived} />
                {/* Below `md` the cells that follow are hidden: where the person stands moves under the name. */}
                <div className="mt-2 space-y-1.5 pl-12 md:hidden">
                  {learning && <EmployeeLearning learning={employee.learning} />}
                  {columns.groups && employee.groups.length > 0 && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{employee.groups.map((g) => g.name).join(' · ')}</p>}
                </div>
              </td>
              {hasDepartment && <td className="hidden px-3 py-3 align-middle whitespace-nowrap text-sm text-slate-600 dark:text-slate-300 xl:table-cell">{employee.department ?? <span className="sr-only">{t('Non renseigné')}</span>}</td>}
              {columns.groups && <td className="hidden px-3 py-3 align-middle md:table-cell"><GroupsCell groups={employee.groups} /></td>}
              {columns.jobTitle && <td className="hidden px-3 py-3 align-middle text-sm text-slate-600 dark:text-slate-300 xl:table-cell">{employee.jobTitle ?? <span className="sr-only">{t('Non renseigné')}</span>}</td>}
              {columns.company && <td className="hidden px-3 py-3 align-middle text-sm text-slate-600 dark:text-slate-300 xl:table-cell">{employee.company ?? <span className="sr-only">{t('Non renseigné')}</span>}</td>}
              {learning && <td className="hidden min-w-[11.5rem] px-3 py-3 align-middle md:table-cell"><EmployeeLearning learning={employee.learning} /></td>}
              {learning && <td className="hidden px-3 py-3 align-middle xl:table-cell"><ActivityCell iso={employee.learning?.lastActivityAt} /></td>}
              {showStrength && <td className="hidden px-3 py-3 align-middle xl:table-cell"><PasswordStrengthBadge level={strengthLevels?.[employee.id]} /></td>}
              {showBadges && <td className="hidden px-3 py-3 align-middle xl:table-cell"><EmployeeBadges summary={badgeSummaries?.[employee.id]} /></td>}
              {showAdded && <td className="hidden whitespace-nowrap px-3 py-3 align-middle text-xs text-slate-500 dark:text-slate-400 xl:table-cell">{formatDate(archived && employee.deletedAt ? employee.deletedAt : employee.createdAt, locale)}</td>}
              <td className="shrink-0 text-right md:px-3 md:py-3 md:pr-5 md:align-middle" onClick={(e) => e.stopPropagation()}>{renderMenu(employee)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Avatar (the photo, or the initials), the name — a link to the profile unless the person has left — and the address underneath, cut with « … » rather than pushing the row wider. */
function PersonCell({ employee, name, href, paused, archived }: { employee: Employee; name: string; href: string | null; paused: boolean; archived: boolean }) {
  const t = useT();
  const className = 'flex min-w-0 items-center gap-3 rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-violet-500';
  const body = (
    <>
      {employee.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`${getApiOrigin()}${employee.avatarUrl}`} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${paused || archived ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' : 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-200'}`}>{initials(employee)}</span>
      )}
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className={`truncate text-sm font-medium ${paused ? 'text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'} ${href ? 'group-hover:text-violet-700 dark:group-hover:text-violet-300' : ''}`}>{name}</span>
          {paused && <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('En pause')}</span>}
          {!archived && needsCompletion(employee) && <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">{t('À compléter')}</span>}
        </span>
        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{employee.email}</span>
      </span>
    </>
  );
  return href ? <Link href={href} onClick={(e) => e.stopPropagation()} className={className}>{body}</Link> : <div className={className}>{body}</div>;
}

/** The first group by name and « +2 » for the others (the full list on hover and for screen readers). A person in no group says so quietly: it is a thing to place. */
function GroupsCell({ groups }: { groups: Employee['groups'] }) {
  const t = useT();
  if (groups.length === 0) return <span className="text-xs text-slate-500 dark:text-slate-400">{t('Aucun groupe')}</span>;
  const rest = groups.length - 1;
  return (
    <span className="flex min-w-0 items-center gap-1.5" title={groups.map((g) => g.name).join(', ')}>
      <span className="min-w-0 max-w-[9rem] truncate text-sm text-slate-700 dark:text-slate-200">{groups[0].name}</span>
      {rest > 0 && <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300" aria-hidden>+{rest}</span>}
      {rest > 0 && <span className="sr-only">{t('{count, plural, one {et # autre groupe : {names}} other {et # autres groupes : {names}}}', { count: rest, names: groups.slice(1).map((g) => g.name).join(', ') })}</span>}
    </span>
  );
}

/** The last known training activity. Nothing known is shown as nothing known — never as « inactive ». */
function ActivityCell({ iso }: { iso?: string | null }) {
  const t = useT();
  const locale = useLocale();
  const words = activityWords(iso, new Date(), t);
  if (!iso || !words) return <><span aria-hidden className="text-slate-300 dark:text-slate-600">–</span><span className="sr-only">{t('Aucune activité de formation enregistrée')}</span></>;
  return <span className="whitespace-nowrap text-sm text-slate-600 dark:text-slate-300" title={new Date(iso).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })}>{words}</span>;
}
