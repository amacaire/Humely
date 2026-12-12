"use client";

import Link from 'next/link';
import { Check, Crown, Eye, RotateCcw, ShieldCheck, Sparkles, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { summarize, toGrantsRevokes, type Catalog } from '../../lib/access';
import { AccessLevelMatrix } from './AccessLevelMatrix';
import { ScopePicker } from '../ScopePicker';
import { useT } from '../../lib/i18n';
import { ROLE_DESCRIPTION, ROLE_LABEL, baselineOf, type CustomRole, type Role, type RoleChoice } from './roles';

export type AccessValue = { choice: RoleChoice; effective: Set<string>; scopedGroupIds: string[] | null };

const ROLE_ICON: Record<Role, typeof Crown> = { OWNER: Crown, ADMIN: ShieldCheck, ANALYST: Eye };

/**
 * The whole "who can do what" decision for one person, in the order people actually think about it:
 *  1. a role (fixed or custom — one list, no hidden coupling),
 *  2. which employees they reach,
 *  3. optional per-person adjustments, folded away by default.
 * Changing the role resets adjustments on purpose: adjustments are relative to a role, and carrying
 * them over silently to a different role is exactly the kind of surprise this screen exists to avoid.
 */
export function AccessEditor({ catalog, customRoles, value, onChange, canManageRoles, canManagePermissions, myPermissions, readOnly, savedRole }: {
  catalog: Catalog;
  customRoles: CustomRole[];
  value: AccessValue;
  onChange: (next: AccessValue) => void;
  canManageRoles: boolean;
  canManagePermissions: boolean;
  myPermissions: Set<string>;
  readOnly?: boolean;
  /** The person's role as saved: taking OWNER or ADMIN away needs « Gérer les rôles » too (absent when inviting). */
  savedRole?: Role;
}) {
  const t = useT();
  const baseline = baselineOf(value.choice, catalog, customRoles);
  const { grants, revokes } = toGrantsRevokes(baseline, value.effective);
  const adjustments = grants.length + revokes.length;
  const [showAdjust, setShowAdjust] = useState(adjustments > 0);
  const summary = summarize(catalog.catalog, value.effective);
  const names = (labels: string[]) => labels.map((l) => t(l)).join(', ');

  function pick(choice: RoleChoice) {
    if (readOnly || choice === value.choice) return;
    onChange({ ...value, choice, effective: new Set(baselineOf(choice, catalog, customRoles)) });
  }

  const roleCard = (choice: RoleChoice, title: string, description: string, Icon: typeof Crown, disabledReason: string | null) => {
    const selected = value.choice === choice;
    const disabled = readOnly || disabledReason !== null;
    return (
      <button
        key={choice}
        type="button"
        onClick={() => pick(choice)}
        disabled={disabled && !selected}
        aria-pressed={selected}
        title={disabledReason ?? undefined}
        className={`relative flex flex-col gap-1 rounded-xl border p-4 text-left transition ${selected ? 'border-violet-500 bg-violet-50/60 ring-2 ring-violet-500/20 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'} ${disabled && !selected ? 'cursor-not-allowed opacity-50' : ''}`}
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><Icon size={15} className="text-violet-600" />{title}</span>
        <span className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{description}</span>
        {disabledReason && !selected && <span className="text-xs font-medium text-amber-800 dark:text-amber-300">{disabledReason}</span>}
        {selected && <Check size={16} className="absolute right-3 top-3 text-violet-600" aria-hidden />}
      </button>
    );
  };

  const holdsAll = (keys: string[]) => keys.every((k) => myPermissions.has(k));
  // An OWNER or ADMIN without the key: every other choice would take that status away.
  const keepsElevated = savedRole !== undefined && savedRole !== 'ANALYST' && !canManageRoles;
  const leaveReason = keepsElevated ? (savedRole === 'OWNER' ? t('Retirer le rôle Propriétaire nécessite le droit « Gérer les rôles »') : t('Retirer le rôle Administrateur nécessite le droit « Gérer les rôles »')) : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Rôle')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('Le rôle définit ce que la personne peut faire. C’est souvent le seul choix nécessaire.')}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(['ANALYST', 'ADMIN', 'OWNER'] as Role[]).map((r) => roleCard(r, t(ROLE_LABEL[r]), t(ROLE_DESCRIPTION[r]), ROLE_ICON[r], r !== 'ANALYST' && !canManageRoles ? t('Nécessite le droit « Gérer les rôles »') : r !== savedRole ? leaveReason : null))}
          {customRoles.map((cr) => {
            const s = summarize(catalog.catalog, new Set(cr.permissions));
            const description = s.manage.length ? t('Gère : {list}', { list: names(s.manage) }) : s.view.length ? t('Consulte : {list}', { list: names(s.view) }) : t('Aucun droit pour l’instant');
            const reason = leaveReason ?? (!canManagePermissions ? t('Nécessite le droit « Gérer les permissions »') : !holdsAll(cr.permissions) ? t('Contient des droits que vous n’avez pas') : null);
            return roleCard(`custom:${cr.id}`, cr.name, description, Sparkles, reason);
          })}
        </div>
        {canManagePermissions && !readOnly && <Link href="/settings/organization/custom-roles?new=1" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('+ Créer un rôle sur mesure')}</Link>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Employés accessibles')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('Limitez si besoin cette personne à certaines équipes.')}</p>
        <fieldset disabled={readOnly || !canManagePermissions} className="mt-4 min-w-0 border-0 p-0 disabled:opacity-60">
          <ScopePicker value={value.scopedGroupIds} onChange={(scopedGroupIds) => onChange({ ...value, scopedGroupIds })} />
        </fieldset>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t('Droits de cette personne')}</h2>
            <p className="mt-1 max-w-xl text-sm text-slate-600 dark:text-slate-400">{t('Les droits viennent du rôle choisi. Un module marqué « Ajusté » diffère du rôle : c’est un ajustement propre à cette personne.')}</p>
            <div className="mt-3 space-y-1 text-sm text-slate-700 dark:text-slate-300">
              {summary.manage.length > 0 && <p><span className="font-semibold text-slate-800 dark:text-slate-200">{t('Gérer :')}</span> {names(summary.manage)}</p>}
              {summary.view.length > 0 && <p><span className="font-semibold text-slate-800 dark:text-slate-200">{t('Consulter :')}</span> {names(summary.view)}</p>}
              {summary.partial.length > 0 && <p><span className="font-semibold text-slate-800 dark:text-slate-200">{t('En partie :')}</span> {names(summary.partial)}</p>}
              {summary.manage.length + summary.view.length + summary.partial.length === 0 && <p>{t('Aucun accès.')}</p>}
            </div>
          </div>
          {adjustments > 0 && <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">{t('{count, plural, one {# ajustement par rapport au rôle} other {# ajustements par rapport au rôle}}', { count: adjustments })}</span>}
        </div>

        {!showAdjust ? (
          <button type="button" onClick={() => setShowAdjust(true)} className="mt-4 inline-flex items-center gap-1.5 min-h-10 text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300"><SlidersHorizontal size={14} />{readOnly || !canManagePermissions ? t('Voir le détail par module') : t('Ajuster pour cette personne uniquement')}</button>
        ) : (
          <div className="mt-4 space-y-3">
            {!readOnly && !canManagePermissions && <p className="text-xs text-amber-700">{t("Vous n'avez pas le droit « Gérer les permissions » — détail en lecture seule.")}</p>}
            <AccessLevelMatrix
              catalog={catalog.catalog}
              effective={value.effective}
              baseline={new Set(baseline)}
              editable={myPermissions}
              onChange={readOnly || !canManagePermissions ? undefined : (effective) => onChange({ ...value, effective })}
            />
            <div className="flex flex-wrap items-center gap-4">
              {adjustments > 0 && !readOnly && canManagePermissions && (
                <button type="button" onClick={() => onChange({ ...value, effective: new Set(baseline) })} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 dark:text-slate-300"><RotateCcw size={14} />{t('Revenir aux droits du rôle')}</button>
              )}
              {adjustments === 0 && <button type="button" onClick={() => setShowAdjust(false)} className="min-h-10 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300">{t('Masquer le détail')}</button>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
