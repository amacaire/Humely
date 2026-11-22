"use client";

import Link from 'next/link';
import { ChevronLeft, ChevronRight, MailPlus, Plus, RotateCw, Search, UserCog, UserMinus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isLastOwnerProtected } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { useMemberAvatars } from '../../../../../lib/member-avatars';
import { UserAvatar } from '../../../../../components/UserAvatar';
import { type Catalog } from '../../../../../lib/access';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { ConfirmDeleteDialog } from '../../../../../components/ui/ConfirmDeleteDialog';
import { AccessTabs } from '../../../../../components/access/AccessTabs';
import { ROLE_LABEL, choiceLabel, toChoice, type CustomRole, type Role } from '../../../../../components/access/roles';
import { HelpLink } from '../../../../../components/help/HelpLink';
import { PAGE_SIZE, buildList, canActOn, paginate, type InvitationRow, type StatusFilter } from '../../../../../lib/members';
import { tx, useLocale, useT } from '../../../../../lib/i18n';

type UserRow = {
  id: string;
  email: string;
  name: string;
  role: Role;
  effectivePermissions: string[];
  permissionGrants: string[];
  permissionRevokes: string[];
  customRoleId: string | null;
  scopedGroupIds: string[] | null;
};
type Group = { id: string; name: string };
type Organization = { name: string };

const ROLE_STYLE: Record<Role, string> = { OWNER: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', ADMIN: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300', ANALYST: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' };
const TABLE_HEADERS = [tx('Membre'), tx('Rôle'), tx('Employés accessibles'), tx('Ajustements'), tx('Statut'), ''];

export default function UsersPage() {
  const t = useT();
  const locale = useLocale();
  const dateShort = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: users = [], isLoading } = useQuery<UserRow[]>({ queryKey: ['users'], queryFn: () => apiFetch('/users') });
  const { data: invitations = [] } = useQuery<InvitationRow[]>({ queryKey: ['invitations'], queryFn: () => apiFetch('/users/invitations') });
  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const { data: catalog } = useQuery<Catalog>({ queryKey: ['permission-catalog'], queryFn: () => apiFetch('/users/permission-catalog') });
  const { data: customRoles = [] } = useQuery<CustomRole[]>({ queryKey: ['custom-roles'], queryFn: () => apiFetch('/custom-roles') });
  // Only used to name groups in the "Employés" column — someone without groups.view still sees a count.
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), retry: false });
  // Colleagues' profile photos, next to their names (one cached map, GET /organizations/me/member-avatars).
  const avatars = useMemberAvatars();
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [permissionFilter, setPermissionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [lastOwnerNotice, setLastOwnerNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<UserRow | null>(null);

  const entries = useMemo(() => {
    const members = users.filter((u) => !permissionFilter || u.effectivePermissions.includes(permissionFilter));
    // A "who may do X" filter is about members: invitations have no rights yet, so they step aside while it is on.
    return buildList(members, permissionFilter ? [] : invitations, search, status);
  }, [users, invitations, search, status, permissionFilter]);
  const paged = paginate(entries, page);

  const removeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['users'] }); queryClient.invalidateQueries({ queryKey: ['organizations', 'mine'] }); toast.success(t('Membre retiré de l’organisation.')); setLastOwnerNotice(null); setRemoving(null); },
    onError: (cause) => {
      setRemoving(null);
      if (isLastOwnerProtected(cause)) setLastOwnerNotice(cause instanceof Error ? cause.message : null);
      else toast.error(cause instanceof Error ? cause.message : t('Action impossible'));
    },
  });
  const resendMutation = useMutation({
    mutationFn: (id: string) => apiFetch<{ status: string }>(`/users/invitations/${id}/resend`, { method: 'POST' }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      if (result.status === 'NOT_SENT') toast.error(t('Le lien est renouvelé, mais l’e-mail n’a pas pu partir. Vérifiez l’envoi des e-mails.'));
      else toast.success(t('Invitation renvoyée.'));
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Renvoi impossible')),
  });
  const revokeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/users/invitations/${id}`, { method: 'DELETE' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['invitations'] }); toast.success(t('Invitation annulée.')); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Annulation impossible')),
  });

  const canInvite = hasPermission('users.create');
  const canRemove = hasPermission('users.delete');
  const orgName = organization?.name ?? t('cette organisation');

  function scopeLabel(row: UserRow) {
    if (row.scopedGroupIds === null) return <span className="text-slate-400 dark:text-slate-500">{t('Tous')}</span>;
    if (row.scopedGroupIds.length === 0) return <span className="text-amber-700">{t('Aucun')}</span>;
    const names = row.scopedGroupIds.map((id) => groupName.get(id)).filter(Boolean) as string[];
    return <span title={names.join(', ')}>{names.length === row.scopedGroupIds.length && names.length <= 2 ? names.join(', ') : t('{count, plural, one {# groupe} other {# groupes}}', { count: row.scopedGroupIds.length })}</span>;
  }

  const empty = users.length === 0 && invitations.length === 0;
  const pending = invitations.filter((i) => i.state === 'PENDING').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Membres & rôles')}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Qui a accès à Humely, et ce que chacun peut faire.')}</p>
          <p className="mt-2"><HelpLink slug="roles-et-permissions" label={t('Guide : rôles et permissions')} /></p>
        </div>
        {canInvite && <Link href="/settings/organization/users/new" className="flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800"><Plus size={14} />{t('Inviter des membres')}</Link>}
      </div>

      <AccessTabs current="members" />

      {lastOwnerNotice && (
        <p className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <span>{lastOwnerNotice}</span>
          <button onClick={() => setLastOwnerNotice(null)} className="shrink-0 font-semibold text-amber-600 hover:text-amber-900">{t('Fermer')}</button>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder={t('Rechercher un membre ou une adresse…')} aria-label={t('Rechercher un membre')} className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs dark:border-slate-800 dark:bg-slate-900" />
        </div>
        <select value={status} onChange={(e) => { setStatus(e.target.value as StatusFilter); setPage(1); }} aria-label={t('Filtrer par statut')} className="h-9 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <option value="ALL">{t('Tous les statuts')}</option>
          <option value="MEMBERS">{t('Membres')}</option>
          <option value="PENDING">{pending ? t('Invitations en attente ({count})', { count: pending }) : t('Invitations en attente')}</option>
          <option value="EXPIRED">{t('Invitations expirées')}</option>
        </select>
        <select value={permissionFilter} onChange={(e) => { setPermissionFilter(e.target.value); setPage(1); }} aria-label={t('Filtrer par droit')} className="h-9 max-w-full rounded-lg border border-slate-200 bg-white px-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <option value="">{t('Qui a le droit de… (tous)')}</option>
          {catalog?.catalog.map((category) => (
            <optgroup key={category.key} label={`${category.icon} ${t(category.label)}`}>
              {category.permissions.map((p) => <option key={p.key} value={p.key}>{t(p.label)}</option>)}
            </optgroup>
          ))}
        </select>
        {(search || permissionFilter || status !== 'ALL') && <span className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">{t('{count, plural, one {# résultat} other {# résultats}}', { count: entries.length })}</span>}
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">{t('Chargement…')}</div>
      ) : empty ? (
        <EmptyState icon={UserCog} title={t('Aucun membre')} description={t('Invitez le premier collaborateur : il reçoit un e-mail et choisit lui-même son mot de passe.')} />
      ) : entries.length === 0 ? (
        <EmptyState icon={Search} title={t('Aucun résultat')} description={t('Aucun membre ni aucune invitation ne correspond à cette recherche.')} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="bg-slate-50/60 dark:bg-slate-800">
                {TABLE_HEADERS.map((h) => <th key={h} className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 first:pl-6 dark:text-slate-500">{h ? t(h) : ''}</th>)}
              </tr></thead>
              <tbody>
                {paged.items.map((entry) => {
                  if (entry.kind === 'invitation') {
                    const inv = entry.invitation;
                    const expired = inv.state === 'EXPIRED';
                    return (
                      <tr key={entry.key} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="px-6 py-3"><div className="flex items-center gap-3"><span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400 dark:border-slate-700"><MailPlus size={14} /></span><div className="min-w-0"><p className="font-medium text-slate-700 dark:text-slate-300">{inv.email}</p><p className="text-xs text-slate-400 dark:text-slate-500">{t('Invité par {name}', { name: inv.invitedByName || t('un administrateur') })}</p></div></div></td>
                        <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${inv.customRoleId ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : ROLE_STYLE[inv.role]}`}>{choiceLabel(toChoice(inv.role, inv.customRoleId), customRoles, t)}</span></td>
                        <td className="px-4 py-3 text-xs text-slate-400 dark:text-slate-500">—</td>
                        <td className="px-4 py-3 text-xs text-slate-300 dark:text-slate-600">—</td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${expired ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'}`}>{expired ? t('Invitation expirée') : t('Invitation en attente')}</span>
                          <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">{expired ? t('Expirée le {date}', { date: dateShort(inv.expiresAt) }) : t('Valable jusqu’au {date}', { date: dateShort(inv.expiresAt) })}</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canInvite && (
                            <div className="flex justify-end gap-2">
                              {inv.canResend && <button type="button" onClick={() => resendMutation.mutate(inv.id)} disabled={resendMutation.isPending} aria-label={t('Renvoyer l’invitation à {email}', { email: inv.email })} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"><RotateCw size={12} aria-hidden />{t('Renvoyer')}</button>}
                              <button type="button" onClick={() => revokeMutation.mutate(inv.id)} disabled={revokeMutation.isPending} aria-label={t('Annuler l’invitation de {email}', { email: inv.email })} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-slate-800"><X size={12} aria-hidden />{t('Annuler')}</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  }
                  const row = entry.member as UserRow;
                  const adjustments = row.permissionGrants.length + row.permissionRevokes.length;
                  const mayAct = canActOn(user?.role, row.role);
                  return (
                    <tr key={entry.key} className="border-t border-slate-100 hover:bg-slate-50/50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                      <td className="px-6 py-3"><div className="flex items-center gap-3"><UserAvatar name={row.name || row.email} avatarDataUrl={avatars[row.id]} size="sm" className="bg-gradient-to-br from-violet-500 to-indigo-600 text-white" /><div className="min-w-0"><Link href={`/settings/organization/users/${row.id}`} className="font-medium text-slate-800 hover:text-violet-600 dark:text-slate-200">{row.name}</Link><p className="text-xs text-slate-400 dark:text-slate-500">{row.email}</p></div></div></td>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${row.customRoleId ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' : ROLE_STYLE[row.role]}`}>{choiceLabel(toChoice(row.role, row.customRoleId), customRoles, t)}</span></td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{scopeLabel(row)}</td>
                      <td className="px-4 py-3 text-xs">{adjustments > 0 ? <span className="rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">{adjustments}</span> : <span className="text-slate-300 dark:text-slate-600">—</span>}</td>
                      <td className="px-4 py-3"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">{t('Actif')}</span></td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Link href={`/settings/organization/users/${row.id}`} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">{mayAct ? t('Gérer les droits') : t('Voir les droits')}</Link>
                          {canRemove && mayAct && row.id !== user?.id && (
                            <button onClick={() => setRemoving(row)} aria-label={t('Retirer {name} de l’organisation', { name: row.name })} title={t('Retirer de l’organisation')} className="inline-flex items-center rounded-lg border border-slate-200 px-2 py-1.5 text-rose-600 hover:bg-rose-50 dark:border-slate-800"><UserMinus size={12} /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {paged.pages > 1 && (
            <nav aria-label={t('Pagination')} className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>{t('{from}–{to} sur {total}', { from: (paged.page - 1) * PAGE_SIZE + 1, to: Math.min(paged.page * PAGE_SIZE, entries.length), total: entries.length })}</span>
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(paged.page - 1)} disabled={paged.page <= 1} aria-label={t('Page précédente')} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:hover:bg-slate-800"><ChevronLeft size={14} /></button>
                <span className="px-2">{t('Page {page} / {pages}', { page: paged.page, pages: paged.pages })}</span>
                <button type="button" onClick={() => setPage(paged.page + 1)} disabled={paged.page >= paged.pages} aria-label={t('Page suivante')} className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-800 dark:hover:bg-slate-800"><ChevronRight size={14} /></button>
              </span>
            </nav>
          )}
        </div>
      )}

      {removing && (
        <ConfirmDeleteDialog
          title={t('Retirer {name} de {org} ?', { name: removing.name, org: orgName })}
          description={t('{name} ({role}) perd l’accès à {org} immédiatement.', { name: removing.name, role: t(ROLE_LABEL[removing.role]), org: orgName })}
          consequences={[
            t('Son compte n’est pas supprimé, et ses accès à d’autres organisations ne changent pas.'),
            t('Son historique dans cette organisation est conservé (journal d’audit).'),
            t('Vous pourrez l’inviter de nouveau plus tard.'),
          ]}
          confirmLabel={t('Retirer de l’organisation')}
          pending={removeMutation.isPending}
          onCancel={() => setRemoving(null)}
          onConfirm={() => removeMutation.mutate(removing.id)}
        />
      )}
    </div>
  );
}
