"use client";

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Lock, Plus, Sparkles } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { summarize, type Catalog } from '../../../../../lib/access';
import { useT } from '../../../../../lib/i18n';
import { ConfirmDeleteDialog } from '../../../../../components/ui/ConfirmDeleteDialog';
import { ROLE_DESCRIPTION, ROLE_LABEL, type CustomRole, type Role } from '../../../../../components/access/roles';
import { Dotted } from '../../../../../components/access/kit/marks';
import { RoleCompare } from '../../../../../components/access/roles/RoleCompare';
import { RoleDetailDialog, RoleEditorDialog } from '../../../../../components/access/roles/RoleDialogs';
import { CustomRoleRow, SystemRoleRow } from '../../../../../components/access/roles/RoleRows';
import { panel, primaryButton } from '../../../../../components/ui/button-styles';

type UserRow = { role: Role; customRoleId: string | null };
const SYSTEM: Role[] = ['OWNER', 'ADMIN', 'ANALYST'];

/**
 * Configuration › Membres & accès › Rôles: the three roles Humely provides (readable, never editable) and the roles of the organisation (created and changed by it),
 * then every role side by side. The roles themselves, their rights and their members come from the API; this page only arranges them.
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
  const [editing, setEditing] = useState<{ role: CustomRole | null; seed: Role | null } | null>(() => (params.get('new') === '1' ? { role: null, seed: null } : null));
  const [viewing, setViewing] = useState<Role | null>(null);
  const [deleting, setDeleting] = useState<CustomRole | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/custom-roles/${id}`, { method: 'DELETE' }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['custom-roles'] }); queryClient.invalidateQueries({ queryKey: ['users'] }); toast.success(t('Rôle supprimé.')); setDeleting(null); },
    onError: (cause) => { setDeleting(null); toast.error(cause instanceof Error ? cause.message : t('Suppression impossible')); },
  });

  const systemCount = (role: Role) => users.filter((u) => u.role === role && !u.customRoleId).length;
  const names = (labels: string[]) => labels.map((l) => t(l)).join(', ');
  const customSummary = (permissions: string[]) => {
    if (!catalog) return '';
    const s = summarize(catalog.catalog, new Set(permissions));
    return [s.manage.length ? t('Gère : {list}', { list: names(s.manage) }) : '', s.view.length ? t('Consulte : {list}', { list: names(s.view) }) : '', s.partial.length ? t('En partie : {list}', { list: names(s.partial) }) : ''].filter(Boolean).join(' · ') || t('Aucun droit');
  };
  const reach = (role: Role) => {
    if (!catalog) return '';
    const s = summarize(catalog.catalog, new Set(catalog.roleDefaults[role] ?? []));
    return [t('{count, plural, one {Gère # module} other {Gère # modules}}', { count: s.manage.length }), s.view.length ? t('{count, plural, one {consulte # module} other {consulte # modules}}', { count: s.view.length }) : ''].filter(Boolean).join(' · ');
  };
  const membersTotal = users.length;
  const addButton = canDefine ? <button type="button" onClick={() => setEditing({ role: null, seed: null })} className={primaryButton}><Plus size={16} aria-hidden />{t('Créer un rôle')}</button> : null;

  const compareColumns = catalog ? [
    ...SYSTEM.map((r) => ({ id: r, label: t(ROLE_LABEL[r]), permissions: new Set(catalog.roleDefaults[r] ?? []) })),
    ...roles.map((r) => ({ id: `custom:${r.id}`, label: r.name, permissions: new Set(r.permissions) })),
  ] : [];

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          <Dotted parts={[
            <strong key="s" className="font-semibold text-slate-950 dark:text-slate-100">{t('3 rôles prédéfinis')}</strong>,
            t('{count, plural, =0 {aucun rôle sur mesure} one {# rôle sur mesure} other {# rôles sur mesure}}', { count: roles.length }),
            t('{count, plural, one {# membre} other {# membres}}', { count: membersTotal }),
          ]} />
        </p>
        {addButton}
      </div>

      <section id="roles-system" aria-labelledby="roles-system-title" className="space-y-3">
        <div>
          <h2 id="roles-system-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Rôles prédéfinis')}</h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400"><Lock size={13} aria-hidden />{t('Fournis par Humely, identiques pour toutes les organisations : ils se consultent, ils ne se modifient pas.')}</p>
        </div>
        <ul className={`${panel} divide-y divide-slate-100 bg-slate-50/60 dark:divide-slate-800 dark:bg-slate-900/60`}>
          {SYSTEM.map((role) => <SystemRoleRow key={role} role={role} name={t(ROLE_LABEL[role])} description={t(ROLE_DESCRIPTION[role])} reach={reach(role)} members={systemCount(role)} onOpen={() => setViewing(role)} />)}
        </ul>
      </section>

      <section id="roles-custom" aria-labelledby="roles-custom-title" className="space-y-3">
        <div>
          <h2 id="roles-custom-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Rôles de votre organisation')}</h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{t('Créés et modifiables par vous, pour des accès que les rôles prédéfinis ne couvrent pas.')}</p>
        </div>
        {isLoading ? (
          <div role="status" className={`${panel} h-24 animate-pulse motion-reduce:animate-none`}><span className="sr-only">{t('Chargement des rôles…')}</span></div>
        ) : roles.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
            <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Sparkles size={20} /></span>
            <p className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{t('Aucun rôle sur mesure')}</p>
            <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">{t('Exemple : « Support RH » qui gère les employés et les formations, mais ne voit pas les campagnes.')}</p>
            {canDefine && <div className="mt-4">{addButton}</div>}
          </div>
        ) : (
          <ul className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
            {roles.map((role) => <CustomRoleRow key={role.id} id={role.id} name={role.name} summary={customSummary(role.permissions)} members={role.memberCount ?? 0} canDefine={canDefine} onEdit={() => setEditing({ role, seed: null })} onDelete={() => setDeleting(role)} />)}
          </ul>
        )}
      </section>

      <section id="roles-compare" aria-labelledby="roles-compare-title" className="space-y-3">
        <div>
          <h2 id="roles-compare-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Comparer les rôles')}</h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{t('Ce que chaque rôle permet, module par module.')}</p>
        </div>
        {catalog ? <RoleCompare catalog={catalog.catalog} columns={compareColumns} /> : <div role="status" className={`${panel} h-40 animate-pulse motion-reduce:animate-none`}><span className="sr-only">{t('Chargement…')}</span></div>}
      </section>

      {viewing && catalog && <RoleDetailDialog role={viewing} members={systemCount(viewing)} catalog={catalog} canDefine={canDefine} onClose={() => setViewing(null)} onUseAsModel={() => { const seed = viewing; setViewing(null); setEditing({ role: null, seed }); }} />}
      {editing && catalog && <RoleEditorDialog role={editing.role} seed={editing.seed} catalog={catalog} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDeleteDialog
          title={t('Supprimer « {name} » ?', { name: deleting.name })}
          description={(deleting.memberCount ?? 0) > 0 ? t('{count, plural, one {# membre repassera au rôle Analyste standard.} other {# membres repasseront au rôle Analyste standard.}}', { count: deleting.memberCount ?? 0 }) : t('Ce rôle n’est attribué à personne.')}
          consequences={(deleting.memberCount ?? 0) > 0 ? [t('Ces membres perdent les droits de ce rôle dès maintenant : ils ont ensuite ceux du rôle Analyste.'), t('L’action est enregistrée dans le journal d’audit.')] : undefined}
          confirmLabel={t('Supprimer le rôle')}
          pending={deleteMutation.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() => deleteMutation.mutate(deleting.id)}
        />
      )}
    </div>
  );
}
