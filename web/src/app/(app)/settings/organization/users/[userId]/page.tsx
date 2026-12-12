"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ListChecks, UserMinus } from 'lucide-react';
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
import { canActOn, mayEndElevated } from '../../../../../../lib/members';
import { useMemberAvatars } from '../../../../../../lib/member-avatars';
import { PersonMark } from '../../../../../../components/access/kit/marks';
import { SaveBar } from '../../../../../../components/settings/SaveBar';
import { describeAccessChange } from '../../../../../../lib/access-diff';
import { focusRing, panel } from '../../../../../../components/ui/button-styles';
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
  const { data: groups = [] } = useQuery<Array<{ id: string; name: string }>>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups'), retry: false });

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
  const canManageRoles = hasPermission('administration.roles.manage');
  // Removing an ADMIN or an OWNER ends that status: it needs « Gérer les rôles », like a demotion (the API enforces it too).
  const removalNeedsRolesKey = hasPermission('users.delete') && !isSelf && !outranked && !mayEndElevated(target.role, canManageRoles);
  const canRemove = hasPermission('users.delete') && !isSelf && !outranked && !removalNeedsRolesKey;
  const consequences = sensitiveConsequences({ role: target.role, effective: saved.effective }, { role: fromChoice(access.choice).role, effective: access.effective }).map((c) => t(c));

  const groupName = (id: string) => groups.find((g) => g.id === id)?.name;
  const savedAdjustments = target.permissionGrants.length + target.permissionRevokes.length;
  const changeLines = dirty ? describeAccessChange(
    { roleLabel: choiceLabel(saved.choice, customRoles, t), permissions: saved.effective, scope: saved.scopedGroupIds },
    { roleLabel: choiceLabel(access.choice, customRoles, t), permissions: access.effective, scope: access.scopedGroupIds },
    catalog.catalog, groupName,
  ) : [];
  // Adjustments are relative to a role: changing the role starts from the new role's own rights (see AccessEditor), and that is said here, not discovered later.
  if (dirty && access.choice !== saved.choice && savedAdjustments > 0) changeLines.splice(1, 0, t('{count, plural, one {# ajustement individuel est réinitialisé} other {# ajustements individuels sont réinitialisés}} avec le changement de rôle', { count: savedAdjustments }));

  function save() {
    if (readOnly || !dirty) return;
    if (consequences.length > 0) setConfirming(true);
    else saveMutation.mutate();
  }

  return (
    <div className="space-y-6 pb-20">
      <Link href="/settings/organization/users" className={`inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100 ${focusRing}`}><ArrowLeft size={15} aria-hidden />{t('Retour aux membres')}</Link>

      <header className="flex items-center gap-4">
        <PersonMark name={target.name || target.email} photo={avatars[target.id]} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-100">{target.name}</h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            <span className="break-all">{target.email}</span> · <span className="font-medium text-slate-800 dark:text-slate-200">{choiceLabel(saved.choice, customRoles, t)}</span>
            {/* A typo at creation or a change of domain: correctable by whoever may edit members (their own included). */}
            {canEdit && <> · <button type="button" onClick={() => setChangingEmail(true)} className={`rounded font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Corriger l’adresse')}</button></>}
          </p>
        </div>
      </header>

      {isSelf && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">{t('C’est votre propre compte : vos droits ne peuvent être modifiés que par une autre personne habilitée.')}</p>}
      {outranked && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">{t('Ce membre a un rôle supérieur au vôtre : vous pouvez consulter ses accès, pas les modifier.')}</p>}
      {!isSelf && !canEdit && <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">{t("Vous n'avez pas le droit « Modifier les utilisateurs » — lecture seule.")}</p>}
      {saveMutation.isError && isLastOwnerProtected(saveMutation.error) && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">{saveMutation.error instanceof Error ? saveMutation.error.message : t('Action bloquée par la protection du dernier propriétaire.')}</p>
      )}

      {dirty && changeLines.length > 0 && (
        <section aria-live="polite" aria-labelledby="access-changes" className={`${panel} hub-reveal border-violet-200 px-5 py-4 dark:border-violet-500/40`}>
          <h2 id="access-changes" className="flex items-center gap-2 text-sm font-semibold text-slate-950 dark:text-slate-100"><ListChecks size={16} aria-hidden className="text-violet-700 dark:text-violet-300" />{t('Ce qui va changer')}</h2>
          <ul className="mt-2 space-y-1 text-sm text-slate-800 dark:text-slate-200">{changeLines.slice(0, 5).map((line) => <li key={line}>{line}</li>)}</ul>
          {changeLines.length > 5 && (
            <details className="mt-1">
              <summary className={`inline-flex min-h-10 cursor-pointer list-none items-center rounded-lg text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing} [&::-webkit-details-marker]:hidden`}>{t('{count, plural, one {Voir # autre changement} other {Voir les # autres changements}}', { count: changeLines.length - 5 })}</summary>
              <ul className="space-y-1 text-sm text-slate-800 dark:text-slate-200">{changeLines.slice(5).map((line) => <li key={line}>{line}</li>)}</ul>
            </details>
          )}
        </section>
      )}

      <AccessEditor
        catalog={catalog}
        customRoles={customRoles}
        value={access}
        onChange={setEdited}
        canManageRoles={canManageRoles}
        savedRole={target.role}
        canManagePermissions={hasPermission('administration.permissions.manage')}
        myPermissions={new Set(me?.permissions ?? [])}
        readOnly={readOnly}
      />

      {!readOnly && <SaveBar dirty={dirty} saving={saveMutation.isPending} summary={changeLines} onSave={save} onCancel={() => setEdited(null)} />}

      {removalNeedsRolesKey && (
        <p role="note" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">{target.role === 'OWNER' ? t('Retirer un propriétaire de l’organisation nécessite le droit « Gérer les rôles ».') : t('Retirer un administrateur de l’organisation nécessite le droit « Gérer les rôles ».')}</p>
      )}

      {canRemove && (
        <section className="rounded-2xl border border-rose-200 bg-white p-6 dark:border-rose-500/30 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Retirer de l’organisation')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('{name} perd l’accès à cette organisation uniquement : son compte et ses éventuels accès à d’autres organisations ne changent pas. Vous pourrez l’inviter de nouveau.', { name: target.name })}</p>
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
