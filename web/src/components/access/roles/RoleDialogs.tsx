'use client';

import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { useT } from '../../../lib/i18n';
import { summarize, type Catalog } from '../../../lib/access';
import { moduleChangeLine, moduleChanges, newlySensitive } from '../../../lib/access-diff';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { Modal } from '../../ui/Modal';
import { primaryButton, quietButton } from '../../ui/button-styles';
import { AccessLevelMatrix } from '../AccessLevelMatrix';
import { ROLE_DESCRIPTION, ROLE_LABEL, type CustomRole, type Role } from '../roles';

const input = 'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus-visible:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

/** A predefined role, opened for reading: what it is for, how far it reaches, and exactly what it allows module by module. It can be taken as the starting point of a role of your own. */
export function RoleDetailDialog({ role, members, catalog, canDefine, onClose, onUseAsModel }: { role: Role; members: number; catalog: Catalog; canDefine: boolean; onClose: () => void; onUseAsModel: () => void }) {
  const t = useT();
  const effective = new Set(catalog.roleDefaults[role] ?? []);
  const s = summarize(catalog.catalog, effective);
  const names = (labels: string[]) => labels.map((l) => t(l)).join(', ');
  return (
    <Modal open onClose={onClose} width="xl" title={t(ROLE_LABEL[role])} description={t(ROLE_DESCRIPTION[role])}
      footer={<>
        {canDefine && <button type="button" onClick={onUseAsModel} className={quietButton}>{t('Créer un rôle à partir de celui-ci')}</button>}
        <button type="button" onClick={onClose} className={primaryButton}>{t('Fermer')}</button>
      </>}>
      <div className="space-y-4">
        <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
          {t('Rôle prédéfini par Humely : il ne peut pas être modifié. Il est attribué à {count, plural, one {# membre} other {# membres}}.', { count: members })}
          {s.manage.length > 0 && <> <strong className="font-semibold text-slate-950 dark:text-slate-100">{t('Gère')}</strong> {names(s.manage)}.</>}
          {s.view.length > 0 && <> <strong className="font-semibold text-slate-950 dark:text-slate-100">{t('Consulte')}</strong> {names(s.view)}.</>}
        </p>
        <div className="max-h-[52vh] overflow-y-auto pr-1"><AccessLevelMatrix catalog={catalog.catalog} effective={effective} /></div>
      </div>
    </Modal>
  );
}

/**
 * Creating or changing a role of the organisation. The rights are chosen module by module (Aucun / Consulter / Gérer, the exact permissions one click away) and a
 * live line says what the role will be able to do. Nobody can hand out a right they do not hold (the server refuses it too). When a role already has members, the
 * save first says what changes and that it applies to them at once; what a change newly hands out that is sensitive (managing members, rights, named data) is said as it is chosen.
 */
export function RoleEditorDialog({ role, seed, catalog, onClose }: { role: CustomRole | null; seed: Role | null; catalog: Catalog; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user: me } = useAuth();
  const myPermissions = new Set(me?.permissions ?? []);
  const members = role?.memberCount ?? 0;
  // A starting point is applied only for keys the person holds themselves — they can never put into a role a right they don't have.
  const seeded = seed ? (catalog.roleDefaults[seed] ?? []).filter((k) => myPermissions.has(k)) : null;
  const [name, setName] = useState(role?.name ?? '');
  const [effective, setEffective] = useState<Set<string>>(new Set(role?.permissions ?? seeded ?? catalog.roleDefaults.ANALYST ?? []));
  const [confirming, setConfirming] = useState(false);

  const before = new Set(role?.permissions ?? []);
  const changes = role ? moduleChanges(catalog.catalog, before, effective) : [];
  const warnings = newlySensitive(before, effective);
  const summary = summarize(catalog.catalog, effective);
  const names = (labels: string[]) => labels.map((l) => t(l)).join(', ');
  const nameChanged = role ? name.trim() !== role.name : false;

  const save = useMutation({
    mutationFn: () => {
      const body = JSON.stringify({ name: name.trim(), permissions: [...effective] });
      return role ? apiFetch(`/custom-roles/${role.id}`, { method: 'PATCH', body }) : apiFetch('/custom-roles', { method: 'POST', body });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['custom-roles'] }); queryClient.invalidateQueries({ queryKey: ['users'] }); toast.success(role ? t('Rôle mis à jour.') : t('Rôle créé.')); onClose(); },
    onError: (cause) => { setConfirming(false); toast.error(cause instanceof Error ? cause.message : t('Enregistrement impossible')); },
  });

  const submit = () => { if (role && members > 0 && (changes.length > 0 || nameChanged)) setConfirming(true); else save.mutate(); };

  return (
    <>
      <Modal open onClose={onClose} width="xl" title={role ? t('Modifier « {name} »', { name: role.name }) : t('Créer un rôle')}
        description={role && members > 0 ? t('{count, plural, one {Les modifications s’appliquent immédiatement au # membre qui a ce rôle.} other {Les modifications s’appliquent immédiatement aux # membres qui ont ce rôle.}}', { count: members }) : t('Donnez un nom au rôle, puis choisissez ce qu’il permet, module par module.')}
        footer={<>
          <button type="button" onClick={onClose} className={quietButton}>{t('Annuler')}</button>
          <button type="button" onClick={submit} disabled={!name.trim() || save.isPending} className={primaryButton}>{save.isPending ? t('Enregistrement…') : role ? t('Enregistrer les modifications') : t('Créer le rôle')}</button>
        </>}>
        <div className="space-y-5">
          <div>
            <label htmlFor="role-name" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Nom du rôle')}</label>
            <input id="role-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Ex. Support RH')} maxLength={120} className={input} />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{t('Partir de')}</span>
            {(['ANALYST', 'ADMIN'] as Role[]).map((r) => <button key={r} type="button" onClick={() => setEffective(new Set((catalog.roleDefaults[r] ?? []).filter((k) => myPermissions.has(k))))} className="min-h-9 rounded-full border border-slate-200 px-3.5 text-[13px] font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200">{t(ROLE_LABEL[r])}</button>)}
            <button type="button" onClick={() => setEffective(new Set())} className="min-h-9 rounded-full border border-slate-200 px-3.5 text-[13px] font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200">{t('Aucun droit')}</button>
          </div>

          <div aria-live="polite" className="rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
            {summary.manage.length + summary.view.length + summary.partial.length === 0
              ? t('Ce rôle n’accorde encore aucun droit.')
              : <>
                  <strong className="font-semibold text-slate-950 dark:text-slate-100">{t('Ce rôle pourra')}</strong>
                  {summary.manage.length > 0 && <> {t('gérer')} {names(summary.manage)}{summary.view.length + summary.partial.length > 0 ? ' ;' : '.'}</>}
                  {summary.view.length > 0 && <> {t('consulter')} {names(summary.view)}{summary.partial.length > 0 ? ' ;' : '.'}</>}
                  {summary.partial.length > 0 && <> {t('et utiliser en partie')} {names(summary.partial)}.</>}
                </>}
          </div>

          {warnings.length > 0 && (
            <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={15} aria-hidden />{t('À savoir avant d’accorder ces droits')}</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-6 text-[13px] leading-5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}

          <div className="max-h-[48vh] overflow-y-auto pr-1">
            <AccessLevelMatrix catalog={catalog.catalog} effective={effective} onChange={setEffective} editable={myPermissions} baseline={role ? before : undefined} />
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => save.mutate()}
        pending={save.isPending}
        layer="top"
        tone="warning"
        title={t('Appliquer ces changements à « {name} » ?', { name: role?.name ?? '' })}
        description={t('{count, plural, one {# membre a ce rôle : il} other {# membres ont ce rôle : ils}} en {count, plural, one {bénéficie} other {bénéficient}} immédiatement.', { count: members })}
        consequences={[...(nameChanged ? [t('Nom : {from} → {to}', { from: role?.name ?? '', to: name.trim() })] : []), ...changes.map(moduleChangeLine), ...warnings]}
        confirmLabel={t('Appliquer')}
      />
    </>
  );
}
