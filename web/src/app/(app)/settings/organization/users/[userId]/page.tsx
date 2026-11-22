"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, isLastOwnerProtected, sendToLogin } from '../../../../../../lib/api';
import { useAuth } from '../../../../../../lib/auth-context';
import { useToast } from '../../../../../../lib/toast-context';
import { effectiveFrom, sameSet, toGrantsRevokes, type Catalog } from '../../../../../../lib/access';
import { ConfirmActionDialog } from '../../../../../../components/campaigns/ConfirmActionDialog';
import { AccessEditor, type AccessValue } from '../../../../../../components/access/AccessEditor';
import { baselineOf, choiceLabel, fromChoice, toChoice, type CustomRole, type Role } from '../../../../../../components/access/roles';
import { sensitiveConsequences } from '../../../../../../components/access/sensitive';
import { ChangeEmailDialog } from '../../../../../../components/access/ChangeEmailDialog';
import { ConfirmDeleteDialog } from '../../../../../../components/ui/ConfirmDeleteDialog';
import { canActOn } from '../../../../../../lib/members';
import { UserAvatar } from '../../../../../../components/UserAvatar';
import { useMemberAvatars } from '../../../../../../lib/member-avatars';
import { useT } from '../../../../../../lib/i18n';

type UserDetail = { id: string; email: string; name: string; role: Role; permissionGrants: string[]; permissionRevokes: string[]; customRoleId: string | null; scopedGroupIds: string[] | null };

export default function EditUserPage() {
  const t = useT();
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user: me, hasPermission } = useAuth();
  const canEdit = hasPermission('users.edit');
  const isSelf = me?.id === params.userId;

  const { data: target, isLoading } = useQuery<UserDetail>({ queryKey: ['user', params.userId], queryFn: () => apiFetch(`/users/${params.userId}`) });
  const { data: catalog } = useQuery<Catalog>({ queryKey: ['permission-catalog'], queryFn: () => apiFetch('/users/permission-catalog') });
  const { data: customRoles = [], isLoading: rolesLoading } = useQuery<CustomRole[]>({ queryKey: ['custom-roles'], queryFn: () => apiFetch('/custom-roles') });

  // null = untouched: the form shows the saved state until the person edits something.
  const [edited, setEdited] = useState<AccessValue | null>(null);
  const [removing, setRemoving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const avatars = useMemberAvatars();

  const ready = target && catalog && !rolesLoading;
  const savedChoice = target ? toChoice(target.role, target.customRoleId) : 'ANALYST';
  const saved: AccessValue | null = ready
    ? { choice: savedChoice, effective: effectiveFrom(baselineOf(savedChoice, catalog, customRoles), target.permissionGrants, target.permissionRevokes), scopedGroupIds: target.scopedGroupIds }
    : null;
  const access = edited ?? saved;

  // Only what actually changed is sent: re-sending unchanged grants/revokes would make the server
  // treat a simple change of scope as a permission edit and refuse it to anyone without
  // « Gérer les permissions ».
  function buildPatch() {
    if (!target || !access || !saved || !catalog) return {};
    const patch: Record<string, unknown> = {};
    if (access.choice !== saved.choice) Object.assign(patch, fromChoice(access.choice));
    const { grants, revokes } = toGrantsRevokes(baselineOf(access.choice, catalog, customRoles), access.effective);
    if (!sameSet(grants, target.permissionGrants) || !sameSet(revokes, target.permissionRevokes)) Object.assign(patch, { permissionGrants: grants, permissionRevokes: revokes });
    const scopeChanged = (access.scopedGroupIds === null) !== (saved.scopedGroupIds === null) || (access.scopedGroupIds !== null && !sameSet(access.scopedGroupIds, saved.scopedGroupIds ?? []));
    if (scopeChanged) patch.scopedGroupIds = access.scopedGroupIds;
    return patch;
  }
  const patch = buildPatch();
  const dirty = Object.keys(patch).length > 0;

  const saveMutation = useMutation({
    mutationFn: () => apiFetch(`/users/${params.userId}`, { method: 'PATCH', body: JSON.stringify(patch) }),
    onSuccess: () => {
      toast.success(t('Droits enregistrés.'));
      queryClient.invalidateQueries({ queryKey: ['user', params.userId] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      router.push('/settings/organization/users');
    },
    onError: (cause) => {
      if (!isLastOwnerProtected(cause)) toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible'));
    },
  });

  const removeMutation = useMutation({
    mutationFn: () => apiFetch(`/users/${params.userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(t('Membre retiré de l’organisation.'));
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['organizations', 'mine'] });
      router.push('/settings/organization/users');
    },
    onError: (cause) => { setRemoving(false); if (!isLastOwnerProtected(cause)) toast.error(cause instanceof Error ? cause.message : t('Action impossible')); },
  });

  if (isLoading || (target && !ready)) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">{t('Chargement…')}</div>;
  if (!target || !access || !saved || !catalog) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">{t('Utilisateur introuvable.')}</div>;

  // Nobody acts on a member ranked above them (the API enforces it too): an ADMIN sees an OWNER's access, never edits it.
  const outranked = !isSelf && !canActOn(me?.role, target.role);
  const readOnly = isSelf || !canEdit || outranked;
  const canRemove = hasPermission('users.delete') && !isSelf && !outranked;
  const consequences = sensitiveConsequences({ role: target.role, effective: saved.effective }, { role: fromChoice(access.choice).role, effective: access.effective }).map((c) => t(c));

  function save() {
    if (readOnly || !dirty) return;
    if (consequences.length > 0) setConfirming(true);
    else saveMutation.mutate();
  }

  return (
    <div className="space-y-6 pb-20">
      <Link href="/settings/organization/users" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} />{t('Retour aux membres')}</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <UserAvatar name={target.name || target.email} avatarDataUrl={avatars[target.id]} size="lg" className="bg-gradient-to-br from-violet-500 to-indigo-600 text-lg text-white" />
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{target.name}</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {target.email} · {choiceLabel(saved.choice, customRoles, t)}
              {/* A typo at creation or a change of domain: correctable by whoever may edit members (their own included). */}
              {canEdit && <> · <button type="button" onClick={() => setChangingEmail(true)} className="font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Corriger l’adresse')}</button></>}
            </p>
          </div>
        </div>
      </div>

      {isSelf && <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">{t('C’est votre propre compte : vos droits ne peuvent être modifiés que par une autre personne habilitée.')}</p>}
      {outranked && <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">{t('Ce membre a un rôle supérieur au vôtre : vous pouvez consulter ses accès, pas les modifier.')}</p>}
      {!isSelf && !canEdit && <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">{t("Vous n'avez pas le droit « Modifier les utilisateurs » — lecture seule.")}</p>}
      {saveMutation.isError && isLastOwnerProtected(saveMutation.error) && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">{saveMutation.error instanceof Error ? saveMutation.error.message : t('Action bloquée par la protection du dernier propriétaire.')}</p>
      )}

      <AccessEditor
        catalog={catalog}
        customRoles={customRoles}
        value={access}
        onChange={setEdited}
        canManageRoles={hasPermission('administration.roles.manage')}
        canManagePermissions={hasPermission('administration.permissions.manage')}
        myPermissions={new Set(me?.permissions ?? [])}
        readOnly={readOnly}
      />

      {!readOnly && (
        <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          <p className="text-xs text-slate-500 dark:text-slate-400">{dirty ? t('Modifications non enregistrées.') : t('Aucune modification.')}</p>
          <div className="flex gap-2">
            {dirty && <button type="button" onClick={() => { setEdited(null); }} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">{t('Annuler')}</button>}
            <button type="button" onClick={save} disabled={!dirty || saveMutation.isPending} className="rounded-xl bg-slate-950 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40">{saveMutation.isPending ? t('Enregistrement…') : t('Enregistrer')}</button>
          </div>
        </div>
      )}

      {canRemove && (
        <section className="rounded-2xl border border-rose-200 bg-white p-6 dark:border-rose-500/30 dark:bg-slate-900">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Retirer de l’organisation')}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('{name} perd l’accès à cette organisation uniquement : son compte et ses éventuels accès à d’autres organisations ne changent pas. Vous pourrez l’inviter de nouveau.', { name: target.name })}</p>
          <button type="button" onClick={() => setRemoving(true)} className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"><UserMinus size={13} aria-hidden />{t('Retirer {name}', { name: target.name })}</button>
        </section>
      )}

      {removing && (
        <ConfirmDeleteDialog
          title={t('Retirer {name} de l’organisation ?', { name: target.name })}
          description={t('Cette personne perd l’accès immédiatement.')}
          consequences={[t('Son compte n’est pas supprimé, ses accès à d’autres organisations ne changent pas.'), t('Son historique ici est conservé (journal d’audit).'), t('Vous pourrez l’inviter de nouveau plus tard.')]}
          confirmLabel={t('Retirer de l’organisation')}
          pending={removeMutation.isPending}
          onCancel={() => setRemoving(false)}
          onConfirm={() => removeMutation.mutate()}
        />
      )}

      <ChangeEmailDialog
        target={target}
        open={changingEmail}
        onClose={() => setChangingEmail(false)}
        onDone={(email) => {
          setChangingEmail(false);
          // One's own address: the API just ended every session of the account, this one included — straight to sign-in.
          if (isSelf) { sendToLogin('email-changed'); return; }
          toast.success(t('Adresse corrigée : {email}. L’ancienne et la nouvelle adresse ont été prévenues, et ses sessions ouvertes fermées.', { email }));
          queryClient.invalidateQueries({ queryKey: ['user', params.userId] });
          queryClient.invalidateQueries({ queryKey: ['users'] });
          if (isSelf) { queryClient.invalidateQueries({ queryKey: ['me'] }); queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }); }
        }}
      />

      {confirming && (
        <ConfirmActionDialog
          tone="danger"
          title={t('Confirmer ces nouveaux droits ?')}
          description={t('{name} aura les accès suivants après l’enregistrement.', { name: target.name })}
          details={consequences}
          confirmLabel={t('Enregistrer')}
          pending={saveMutation.isPending}
          onCancel={() => setConfirming(false)}
          onConfirm={() => saveMutation.mutate()}
        />
      )}
    </div>
  );
}
