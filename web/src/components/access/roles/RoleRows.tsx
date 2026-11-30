'use client';

import Link from 'next/link';
import { Eye, Lock, MoreHorizontal, Pencil, Trash2, Users } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { DropdownMenu } from '../../ui/DropdownMenu';
import { quietButton } from '../../ui/button-styles';
import { ROLE_ICON } from '../kit/marks';
import type { Role } from '../roles';

const menuTrigger = 'flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800';

/** The members count of a role, as a link to the members who hold it (the Members page opens already filtered on that role). */
function MembersLink({ count, filter }: { count: number; filter: string }) {
  const t = useT();
  const label = t('{count, plural, one {# membre} other {# membres}}', { count });
  return count > 0
    ? <Link href={`/settings/organization/users?role=${encodeURIComponent(filter)}`} className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-slate-800 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200"><Users size={14} aria-hidden />{label}</Link>
    : <span className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400"><Users size={14} aria-hidden />{label}</span>;
}

/** A role provided by the platform: what it is, how far it reaches, who holds it, and the way to its detail. It cannot be changed — the row says nothing about that, its section does. */
export function SystemRoleRow({ role, name, description, reach, members, onOpen }: { role: Role; name: string; description: string; reach: string; members: number; onOpen: () => void }) {
  const t = useT();
  const Icon = ROLE_ICON[role];
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
      <span aria-hidden className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-700 ring-1 ring-slate-200 sm:flex dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"><Icon size={18} /></span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{name}</h3>
        <p className="mt-0.5 text-sm leading-6 text-slate-700 dark:text-slate-300">{description}</p>
        <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-400">{reach}</p>
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <MembersLink count={members} filter={role} />
        <button type="button" onClick={onOpen} aria-label={t('Voir le détail du rôle {name}', { name })} className={`${quietButton} min-h-9 px-3 text-[13px]`}><Eye size={14} aria-hidden />{t('Voir le détail')}</button>
      </div>
    </li>
  );
}

/** A role of the organisation: its name, what it lets people do (as the permission catalogue words it), who holds it, and its actions. */
export function CustomRoleRow({ id, name, summary, members, canDefine, onEdit, onDelete }: { id: string; name: string; summary: string; members: number; canDefine: boolean; onEdit: () => void; onDelete: () => void }) {
  const t = useT();
  const Icon = ROLE_ICON.custom;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
      <span aria-hidden className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 sm:flex dark:bg-violet-500/15 dark:text-violet-300"><Icon size={18} /></span>
      <div className="min-w-0 flex-1">
        <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{name}</h3>
        <p className="mt-0.5 line-clamp-2 text-sm leading-6 text-slate-700 dark:text-slate-300">{summary}</p>
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <MembersLink count={members} filter={`custom:${id}`} />
        {canDefine && (
          <span className="flex items-center gap-1">
            <button type="button" onClick={onEdit} aria-label={t('Modifier le rôle {name}', { name })} className={`${quietButton} min-h-9 px-3 text-[13px]`}><Pencil size={14} aria-hidden />{t('Modifier')}</button>
            <DropdownMenu ariaLabel={t('Autres actions pour {name}', { name })} triggerClassName={menuTrigger} trigger={<MoreHorizontal size={18} aria-hidden />} items={[{ label: t('Supprimer le rôle'), icon: <Trash2 size={15} aria-hidden />, danger: true, onClick: onDelete }]} />
          </span>
        )}
      </div>
    </li>
  );
}

export const LockedNote = ({ children }: { children: React.ReactNode }) => <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400"><Lock size={12} aria-hidden />{children}</p>;
