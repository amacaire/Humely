'use client';

import Link from 'next/link';
import { MailPlus, MoreHorizontal, RotateCw, Trash2, UserMinus } from 'lucide-react';
import { tx, useLocale, useT } from '../../../lib/i18n';
import { scopeWord } from '../../../lib/access-diff';
import type { InvitationRow } from '../../../lib/members';
import { DropdownMenu } from '../../ui/DropdownMenu';
import { quietButton } from '../../ui/button-styles';
import { Dotted, PersonMark, StatusDot } from '../kit/marks';

/** The columns of the list on a wide screen (one grid for the header and every row, so they line up); on a phone each row is a stacked block. */
export const MEMBER_GRID = 'md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.8fr)_minmax(8.5rem,1.2fr)_11rem] md:items-center md:gap-x-4';
export const MEMBER_COLUMNS = [tx('Membre'), tx('Rôle et accès'), tx('Statut')];

const fact = 'text-sm text-slate-800 dark:text-slate-200';
const label = 'mb-0.5 block text-xs font-medium text-slate-500 md:sr-only dark:text-slate-400';
const menuTrigger = 'flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800';

export type MemberView = {
  id: string; name: string; email: string; roleLabel: string; adjustments: number; scopedGroupIds: string[] | null; photo?: string | null;
  isSelf: boolean; mayAct: boolean; canRemove: boolean;
};

/** One member: who they are, their role (and how many adjustments they carry), who they reach, their state, and the way to their rights. */
export function MemberRowView({ member, groupName, onRemove }: { member: MemberView; groupName: (id: string) => string | undefined; onRemove: () => void }) {
  const t = useT();
  const locale = useLocale();
  const href = `/settings/organization/users/${member.id}`;
  return (
    <li className={`px-5 py-4 ${MEMBER_GRID} hover:bg-slate-50/70 dark:hover:bg-slate-800/40`}>
      <div className="flex min-w-0 items-center gap-3">
        <PersonMark name={member.name || member.email} photo={member.photo} />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-slate-950 dark:text-slate-100">
            <Link href={href} className="rounded outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400">{member.name}</Link>
            {member.isSelf && <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">{t('vous')}</span>}
          </p>
          <p className="truncate text-[13px] text-slate-600 dark:text-slate-400">{member.email}</p>
        </div>
      </div>
      <div className="mt-3 md:mt-0">
        <span className={label}>{t('Rôle et accès')}</span>
        <p className={`${fact} font-medium`}>{member.roleLabel}</p>
        <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Accès : {scope}', { scope: scopeWord(member.scopedGroupIds, groupName).toLocaleLowerCase(locale) })}</p>
        {member.adjustments > 0 && <p className="text-xs font-medium text-violet-700 dark:text-violet-300">{t('{count, plural, one {# ajustement individuel} other {# ajustements individuels}}', { count: member.adjustments })}</p>}
      </div>
      <div className="mt-2 md:mt-0"><span className={label}>{t('Statut')}</span><StatusDot tone="ok">{t('Actif')}</StatusDot></div>
      <div className="mt-3 flex items-center gap-1.5 md:mt-0 md:justify-end">
        <Link href={href} className={`${quietButton} min-h-9 px-3 text-[13px]`}>{member.mayAct ? t('Gérer les droits') : t('Voir les droits')}</Link>
        {member.canRemove
          ? <DropdownMenu ariaLabel={t('Autres actions pour {name}', { name: member.name })} triggerClassName={menuTrigger} trigger={<MoreHorizontal size={18} aria-hidden />} items={[{ label: t('Retirer de l’organisation'), icon: <UserMinus size={15} aria-hidden />, danger: true, onClick: onRemove }]} />
          : <span aria-hidden className="hidden h-10 w-10 md:block" />}
      </div>
    </li>
  );
}

/** One invitation, in the same list: the address, who invited, what they will be, and whether it is still open. */
export function InvitationRowView({ invitation, roleLabel, dateShort, canManage, resending, onResend, onRevoke }: {
  invitation: InvitationRow; roleLabel: string; dateShort: (iso: string) => string; canManage: boolean; resending: boolean; onResend: () => void; onRevoke: () => void;
}) {
  const t = useT();
  const expired = invitation.state === 'EXPIRED';
  return (
    <li className={`px-5 py-4 ${MEMBER_GRID} hover:bg-slate-50/70 dark:hover:bg-slate-800/40`}>
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400"><MailPlus size={16} /></span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-slate-950 dark:text-slate-100">{invitation.email}</p>
          <p className="truncate text-[13px] text-slate-600 dark:text-slate-400">{t('Invité par {name}', { name: invitation.invitedByName })}</p>
        </div>
      </div>
      <div className="mt-3 md:mt-0"><span className={label}>{t('Rôle et accès')}</span><p className={`${fact} font-medium`}>{roleLabel}</p><p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Accès défini à l’acceptation')}</p></div>
      <div className="mt-2 md:mt-0">
        <span className={label}>{t('Statut')}</span>
        <StatusDot tone={expired ? 'error' : 'attention'}>{expired ? t('Expirée') : t('En attente')}</StatusDot>
        <p className="text-xs text-slate-600 dark:text-slate-400"><Dotted parts={[expired ? t('Invitation expirée le {date}', { date: dateShort(invitation.expiresAt) }) : t('Invitation valable jusqu’au {date}', { date: dateShort(invitation.expiresAt) })]} /></p>
      </div>
      <div className="mt-3 flex items-center gap-1.5 md:mt-0 md:justify-end">
        {canManage ? (
          <>
            {invitation.canResend && <button type="button" onClick={onResend} disabled={resending} aria-label={t('Renvoyer l’invitation à {email}', { email: invitation.email })} className={`${quietButton} min-h-9 px-3 text-[13px]`}><RotateCw size={14} aria-hidden />{t('Renvoyer')}</button>}
            <DropdownMenu ariaLabel={t('Autres actions pour {name}', { name: invitation.email })} triggerClassName={menuTrigger} trigger={<MoreHorizontal size={18} aria-hidden />} items={[{ label: t('Annuler l’invitation'), icon: <Trash2 size={15} aria-hidden />, danger: true, onClick: onRevoke }]} />
          </>
        ) : null}
      </div>
    </li>
  );
}
