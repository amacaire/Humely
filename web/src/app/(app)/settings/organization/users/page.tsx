"use client";

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Plus, Search, UserCog } from 'lucide-react';
import { Suspense, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isLastOwnerProtected } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { useMemberAvatars } from '../../../../../lib/member-avatars';
import { type Catalog } from '../../../../../lib/access';
import { ConfirmDeleteDialog } from '../../../../../components/ui/ConfirmDeleteDialog';
import { ROLE_LABEL, choiceLabel, toChoice, type CustomRole, type Role } from '../../../../../components/access/roles';
import { PAGE_SIZE, buildList, canActOn, mayEndElevated, paginate, type InvitationRow, type StatusFilter } from '../../../../../lib/members';
import { useLocale, useT } from '../../../../../lib/i18n';
import { FilterChips, SearchField, SelectField } from '../../../../../components/access/kit/fields';
import { Dotted } from '../../../../../components/access/kit/marks';
import { InvitationRowView, MEMBER_COLUMNS, MEMBER_GRID, MemberRowView } from '../../../../../components/access/members/MemberRows';
import { focusRing, panel, primaryButton, quietButton } from '../../../../../components/ui/button-styles';

type UserRow = {
  id: string; email: string; name: string; role: Role; effectivePermissions: string[]; permissionGrants: string[]; permissionRevokes: string[]; customRoleId: string | null; scopedGroupIds: string[] | null;
};
type Group = { id: string; name: string };
type Organization = { name: string };

/** Configuration › Membres & accès › Membres: who can enter the organisation, with which role, reaching which employees — members and open invitations in one list. */
export default function UsersPage() {
  return <Suspense fallback={null}><MembersView /></Suspense>;
}

function MembersView() {
  const t = useT();
  const locale = useLocale();
  const params = useSearchParams();
  const dateShort = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: users = [], isLoading } = useQuery<UserRow[]>({ queryKey: ['users'], queryFn: () => apiFetch('/users') });
  const { data: invitations = [] } = useQuery<InvitationRow[]>({ queryKey: ['invitations'], queryFn: () => apiFetch('/users/invitations') });
  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const { data: catalog } = useQuery<Catalog>({ queryKey: ['permission-catalog'], queryFn: () => apiFetch('/users/permission-catalog') });
  const { data: customRoles = [] } = useQuery<CustomRole[]>({ queryKey: ['custom-roles'], queryFn: () => apiFetch('/custom-roles') });
  // Only used to name groups in the "Employés accessibles" column — someone without groups.view still sees a count.
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), retry: false });
  const avatars = useMemberAvatars();
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [role, setRole] = useState(() => params.get('role') ?? '');
  const [permissionFilter, setPermissionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [lastOwnerNotice, setLastOwnerNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState<UserRow | null>(null);

  const entries = useMemo(() => {
    const members = users.filter((u) => !permissionFilter || u.effectivePermissions.includes(permissionFilter));
    // A "who may do X" filter is about members: invitations have no rights yet, so they step aside while it is on.
    return buildList(members, permissionFilter ? [] : invitations, search, status, role);
  }, [users, invitations, search, status, role, permissionFilter]);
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
  const pending = invitations.filter((i) => i.state === 'PENDING').length;
  const empty = users.length === 0 && invitations.length === 0;

  const permissionLabel = (key: string) => { for (const c of catalog?.catalog ?? []) { const hit = c.permissions.find((p) => p.key === key); if (hit) return t(hit.label); } return key; };
  const statusLabel: Record<StatusFilter, string> = { ALL: '', MEMBERS: t('Membres'), PENDING: t('Invitations en attente'), EXPIRED: t('Invitations expirées') };
  const roleName = (choice: string) => choiceLabel(choice as `custom:${string}` | Role, customRoles, t);
  const chips = [
    ...(status !== 'ALL' ? [{ key: 'status', label: statusLabel[status] }] : []),
    ...(role ? [{ key: 'role', label: t('Rôle : {role}', { role: roleName(role) }) }] : []),
    ...(permissionFilter ? [{ key: 'permission', label: t('Peut : {right}', { right: permissionLabel(permissionFilter) }) }] : []),
  ];
  const filtered = chips.length > 0 || search.trim() !== '';
  const reset = () => { setSearch(''); setStatus('ALL'); setRole(''); setPermissionFilter(''); setPage(1); };
  const removeChip = (key: string) => { if (key === 'status') setStatus('ALL'); else if (key === 'role') setRole(''); else if (key === 'permission') setPermissionFilter(''); setPage(1); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          <Dotted parts={[
            <strong key="m" className="font-semibold text-slate-950 dark:text-slate-100">{t('{count, plural, one {# membre} other {# membres}}', { count: users.length })}</strong>,
            pending > 0 ? t('{count, plural, one {# invitation en attente} other {# invitations en attente}}', { count: pending }) : null,
          ]} />
        </p>
        {canInvite && <Link href="/settings/organization/users/new" className={primaryButton}><Plus size={16} aria-hidden />{t('Inviter des membres')}</Link>}
      </div>

      {lastOwnerNotice && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span>{lastOwnerNotice}</span>
          <button type="button" onClick={() => setLastOwnerNotice(null)} className={`shrink-0 rounded font-semibold underline ${focusRing}`}>{t('Fermer')}</button>
        </p>
      )}

      <div id="members-list" role="search" aria-label={t('Filtrer les membres')} className="space-y-3">
        <SearchField value={search} onChange={(v) => { setSearch(v); setPage(1); }} label={t('Rechercher un membre')} placeholder={t('Rechercher un nom ou une adresse e-mail')} />
        <div className="grid gap-2.5 sm:grid-cols-3">
          <SelectField label={t('Filtrer par statut')} value={status} onChange={(v) => { setStatus(v as StatusFilter); setPage(1); }}>
            <option value="ALL">{t('Tous les statuts')}</option>
            <option value="MEMBERS">{t('Membres')}</option>
            <option value="PENDING">{pending ? t('Invitations en attente ({count})', { count: pending }) : t('Invitations en attente')}</option>
            <option value="EXPIRED">{t('Invitations expirées')}</option>
          </SelectField>
          <SelectField label={t('Filtrer par rôle')} value={role} onChange={(v) => { setRole(v); setPage(1); }}>
            <option value="">{t('Tous les rôles')}</option>
            {(['OWNER', 'ADMIN', 'ANALYST'] as Role[]).map((r) => <option key={r} value={r}>{t(ROLE_LABEL[r])}</option>)}
            {customRoles.length > 0 && <optgroup label={t('Rôles sur mesure')}>{customRoles.map((cr) => <option key={cr.id} value={`custom:${cr.id}`}>{cr.name}</option>)}</optgroup>}
          </SelectField>
          <SelectField label={t('Filtrer par droit')} value={permissionFilter} onChange={(v) => { setPermissionFilter(v); setPage(1); }}>
            <option value="">{t('Qui a le droit de… (tous)')}</option>
            {catalog?.catalog.map((category) => (
              <optgroup key={category.key} label={t(category.label)}>
                {category.permissions.map((p) => <option key={p.key} value={p.key}>{t(p.label)}</option>)}
              </optgroup>
            ))}
          </SelectField>
        </div>
        <FilterChips items={chips} onRemove={removeChip} onReset={reset} />
        {filtered && <p className="text-sm text-slate-600 dark:text-slate-400" aria-live="polite">{t('{count, plural, one {# résultat} other {# résultats}}', { count: entries.length })}</p>}
      </div>

      {isLoading ? (
        <div role="status" className={`${panel} space-y-4 p-5`}><span className="sr-only">{t('Chargement des membres…')}</span>{[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><span className="h-9 w-9 animate-pulse rounded-full bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><span className="h-4 w-1/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div>)}</div>
      ) : empty ? (
        <div className={`${panel} flex flex-col items-center px-6 py-14 text-center`}>
          <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><UserCog size={20} /></span>
          <p className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{t('Aucun membre')}</p>
          <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{t('Invitez le premier collaborateur : il reçoit un e-mail et choisit lui-même son mot de passe.')}</p>
        </div>
      ) : entries.length === 0 ? (
        <div className={`${panel} flex flex-col items-center px-6 py-14 text-center`}>
          <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Search size={20} /></span>
          <p className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{t('Aucun résultat')}</p>
          <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{t('Aucun membre ni aucune invitation ne correspond à ces critères.')}</p>
          <button type="button" onClick={reset} className={`${quietButton} mt-4`}>{t('Réinitialiser les filtres')}</button>
        </div>
      ) : (
        <div className={`${panel} overflow-hidden`}>
          <div aria-hidden className={`hidden border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300 ${MEMBER_GRID}`}>
            {MEMBER_COLUMNS.map((h) => <span key={h}>{t(h)}</span>)}<span />
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {paged.items.map((entry) => {
              if (entry.kind === 'invitation') {
                const inv = entry.invitation;
                return <InvitationRowView key={entry.key} invitation={inv} roleLabel={choiceLabel(toChoice(inv.role, inv.customRoleId), customRoles, t)} dateShort={dateShort} canManage={canInvite} resending={resendMutation.isPending} onResend={() => resendMutation.mutate(inv.id)} onRevoke={() => revokeMutation.mutate(inv.id)} />;
              }
              const row = entry.member as UserRow;
              const mayAct = canActOn(user?.role, row.role);
              return (
                <MemberRowView
                  key={entry.key}
                  groupName={(id) => groupName.get(id)}
                  onRemove={() => setRemoving(row)}
                  member={{ id: row.id, name: row.name, email: row.email, roleLabel: choiceLabel(toChoice(row.role, row.customRoleId), customRoles, t), adjustments: row.permissionGrants.length + row.permissionRevokes.length, scopedGroupIds: row.scopedGroupIds, photo: avatars[row.id], isSelf: row.id === user?.id, mayAct, canRemove: canRemove && mayAct && row.id !== user?.id && mayEndElevated(row.role, hasPermission('administration.roles.manage')) }}
                />
              );
            })}
          </ul>
          {paged.pages > 1 && (
            <nav aria-label={t('Pagination')} className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <span>{t('{from}–{to} sur {total}', { from: (paged.page - 1) * PAGE_SIZE + 1, to: Math.min(paged.page * PAGE_SIZE, entries.length), total: entries.length })}</span>
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => setPage(paged.page - 1)} disabled={paged.page <= 1} aria-label={t('Page précédente')} className={`${quietButton} h-10 w-10 !px-0`}><ChevronLeft size={16} aria-hidden /></button>
                <span className="px-2">{t('Page {page} / {pages}', { page: paged.page, pages: paged.pages })}</span>
                <button type="button" onClick={() => setPage(paged.page + 1)} disabled={paged.page >= paged.pages} aria-label={t('Page suivante')} className={`${quietButton} h-10 w-10 !px-0`}><ChevronRight size={16} aria-hidden /></button>
              </span>
            </nav>
          )}
        </div>
      )}

      {removing && (
        <ConfirmDeleteDialog
          title={t('Retirer {name} de {org} ?', { name: removing.name, org: orgName })}
          description={t('{name} ({role}) perd l’accès à {org} immédiatement.', { name: removing.name, role: choiceLabel(toChoice(removing.role, removing.customRoleId), customRoles, t), org: orgName })}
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
