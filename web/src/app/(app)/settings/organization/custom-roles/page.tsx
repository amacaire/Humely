"use client";

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Crown, Eye, Lock, Pencil, Plus, ShieldCheck, Sparkles, Trash2, Users } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { summarize, type Catalog } from '../../../../../lib/access';
import { Modal } from '../../../../../components/ui/Modal';
import { ConfirmDeleteDialog } from '../../../../../components/ui/ConfirmDeleteDialog';
import { AccessTabs } from '../../../../../components/access/AccessTabs';
import { AccessLevelMatrix } from '../../../../../components/access/AccessLevelMatrix';
import { ROLE_DESCRIPTION, ROLE_LABEL, type CustomRole, type Role } from '../../../../../components/access/roles';
import { HelpLink } from '../../../../../components/help/HelpLink';
import { useT } from '../../../../../lib/i18n';

type UserRow = { role: Role; customRoleId: string | null };
const SYSTEM: Array<{ role: Role; Icon: typeof Crown }> = [{ role: 'OWNER', Icon: Crown }, { role: 'ADMIN', Icon: ShieldCheck }, { role: 'ANALYST', Icon: Eye }];

/**
 * The roles tab of "Membres & rôles": the three system roles (read-only, but inspectable — people
 * need to know what "Administrateur" actually means before choosing it) next to the organization's
 * own roles (docs/audits/permissions-audit.md §J action #16).
 */
export default function RolesPage() {
  return <Suspense fallback={null}><RolesView /></Suspense>;
}

function RolesView() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canDefine = hasPermission('administration.permissions.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const { data: roles = [], isLoading } = useQuery<CustomRole[]>({ queryKey: ['custom-roles'], queryFn: () => apiFetch('/custom-roles') });
  const { data: catalog } = useQuery<Catalog>({ queryKey: ['permission-catalog'], queryFn: () => apiFetch('/users/permission-catalog') });
  const { data: users = [] } = useQuery<UserRow[]>({ queryKey: ['users'], queryFn: () => apiFetch('/users') });
  const [editing, setEditing] = useState<CustomRole | 'new' | null>(() => (params.get('new') === '1' ? 'new' : null));
  const [viewing, setViewing] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState<CustomRole | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/custom-roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['custom-roles'] }); queryClient.invalidateQueries({ queryKey: ['users'] }); toast.success(t('Rôle supprimé.')); setDeleting(null); },
    onError: (cause) => { setDeleting(null); toast.error(cause instanceof Error ? cause.message : t('Suppression impossible')); },
  });

  const systemCount = (role: Role) => users.filter((u) => u.role === role && !u.customRoleId).length;
  const describe = (permissions: string[]) => {
    if (!catalog) return '';
    const s = summarize(catalog.catalog, new Set(permissions));
    const names = (labels: string[]) => labels.map((l) => t(l)).join(', ');
    return [s.manage.length ? t('Gère : {list}', { list: names(s.manage) }) : '', s.view.length ? t('Consulte : {list}', { list: names(s.view) }) : ''].filter(Boolean).join(' · ') || t('Aucun droit');
  };

  const card = (key: string, title: string, Icon: typeof Crown, description: string, count: number, actions: React.ReactNode, badge?: string) => (
    <div key={key} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Icon size={15} className="text-violet-600" />{title}</p>
        {badge && <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400"><Lock size={10} />{badge}</span>}
      </div>
      <p className="mt-2 flex-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500"><Users size={12} aria-hidden />{t('{count, plural, one {# membre} other {# membres}}', { count })}</span>
        <div className="flex gap-1.5">{actions}</div>
      </div>
    </div>
  );
  const smallButton = 'inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Membres & rôles')}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Un rôle regroupe des droits sous un nom, pour les attribuer en un clic.')}</p>
          <p className="mt-2"><HelpLink slug="roles-et-permissions" label={t('Guide : rôles et permissions')} /></p>
        </div>
        {canDefine && <button onClick={() => setEditing('new')} className="flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800"><Plus size={14} />{t('Créer un rôle')}</button>}
      </div>

      <AccessTabs current="roles" />

      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Rôles système')}</h3>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {SYSTEM.map(({ role, Icon }) => card(role, t(ROLE_LABEL[role]), Icon, t(ROLE_DESCRIPTION[role]), systemCount(role), <button onClick={() => setViewing(role)} className={smallButton}><Eye size={12} />{t('Voir le détail')}</button>, t('Système')))}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Rôles sur mesure')}</h3>
        {isLoading ? <p className="text-sm text-slate-400">{t('Chargement…')}</p> : roles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t('Aucun rôle sur mesure')}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{t('Exemple : « Support RH » qui gère les employés et les formations, mais ne voit pas les campagnes.')}</p>
            {canDefine && <button onClick={() => setEditing('new')} className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"><Plus size={13} />{t('Créer un rôle')}</button>}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => card(role.id, role.name, Sparkles, describe(role.permissions), role.memberCount ?? 0, canDefine ? <>
              <button onClick={() => setEditing(role)} className={smallButton}><Pencil size={12} />{t('Modifier')}</button>
              <button onClick={() => setDeleting(role)} aria-label={t('Supprimer {name}', { name: role.name })} className={`${smallButton} text-rose-600`}><Trash2 size={12} /></button>
            </> : null))}
          </div>
        )}
      </section>

      {viewing && catalog && (
        <Modal open onClose={() => setViewing(null)} width="xl" title={t(ROLE_LABEL[viewing])} description={t(ROLE_DESCRIPTION[viewing])}>
          <AccessLevelMatrix catalog={catalog.catalog} effective={new Set(catalog.roleDefaults[viewing] ?? [])} />
        </Modal>
      )}
      {editing && catalog && <RoleEditor role={editing === 'new' ? null : editing} catalog={catalog} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDeleteDialog
          title={t('Supprimer « {name} » ?', { name: deleting.name })}
          description={(deleting.memberCount ?? 0) > 0 ? t('{count, plural, one {# membre repassera au rôle Analyste standard.} other {# membres repasseront au rôle Analyste standard.}}', { count: deleting.memberCount ?? 0 }) : t('Ce rôle n’est attribué à personne.')}
          confirmLabel={t('Supprimer le rôle')}
          pending={deleteMutation.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleteMutation.mutate(deleting.id)}
        />
      )}
    </div>
  );
}

function RoleEditor({ role, catalog, onClose }: { role: CustomRole | null; catalog: Catalog; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user: me } = useAuth();
  const myPermissions = new Set(me?.permissions ?? []);
  const [name, setName] = useState(role?.name ?? '');
  const [effective, setEffective] = useState<Set<string>>(new Set(role?.permissions ?? catalog.roleDefaults.ANALYST ?? []));

  const save = useMutation({
    mutationFn: () => {
      const body = JSON.stringify({ name: name.trim(), permissions: [...effective] });
      return role ? apiFetch(`/custom-roles/${role.id}`, { method: 'PATCH', body }) : apiFetch('/custom-roles', { method: 'POST', body });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['custom-roles'] }); queryClient.invalidateQueries({ queryKey: ['users'] }); toast.success(role ? t('Rôle mis à jour.') : t('Rôle créé.')); onClose(); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  // A starting point is applied only for keys the person holds themselves — they can never put into
  // a role a right they don't have (the server refuses it anyway).
  const startFrom = (r: Role) => setEffective(new Set((catalog.roleDefaults[r] ?? []).filter((k) => myPermissions.has(k))));

  return (
    <Modal
      open
      onClose={onClose}
      width="xl"
      title={role ? t('Modifier « {name} »', { name: role.name }) : t('Créer un rôle')}
      description={role && (role.memberCount ?? 0) > 0 ? t('{count, plural, one {Les modifications s’appliquent immédiatement au # membre qui a ce rôle.} other {Les modifications s’appliquent immédiatement aux # membres qui ont ce rôle.}}', { count: role.memberCount ?? 0 }) : t('Choisissez un niveau pour chaque module.')}
      footer={<>
        <button onClick={onClose} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800">{t('Annuler')}</button>
        <button onClick={() => save.mutate()} disabled={!name.trim() || save.isPending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40">{save.isPending ? t('Enregistrement…') : t('Enregistrer')}</button>
      </>}
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="role-name" className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Nom du rôle')}</label>
          <input id="role-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Ex. Support RH')} maxLength={120} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3 text-sm dark:border-slate-800" />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-400">{t('Partir de :')}</span>
          {(['ANALYST', 'ADMIN'] as Role[]).map((r) => <button key={r} type="button" onClick={() => startFrom(r)} className="rounded-full border border-slate-200 px-3 py-1 font-semibold text-slate-600 hover:border-violet-300 hover:text-violet-700 dark:border-slate-800 dark:text-slate-400">{t(ROLE_LABEL[r])}</button>)}
          <button type="button" onClick={() => setEffective(new Set())} className="rounded-full border border-slate-200 px-3 py-1 font-semibold text-slate-600 hover:border-violet-300 hover:text-violet-700 dark:border-slate-800 dark:text-slate-400">{t('Rien')}</button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto pr-1">
          <AccessLevelMatrix catalog={catalog.catalog} effective={effective} onChange={setEffective} editable={myPermissions} />
        </div>
      </div>
    </Modal>
  );
}
