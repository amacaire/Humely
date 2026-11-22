"use client";

import { KeyRound } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { ConfirmDialog } from '../../../../../components/ui/ConfirmDialog';
import { useState } from 'react';
import { useT } from '../../../../../lib/i18n';

type Organization = { name: string; requireMfa: boolean };

/**
 * Organization-wide security POLICY — never a member's own MFA (that is Mon compte → Sécurité).
 * "Exiger la MFA" affects every member's next login; it does not enable MFA on anyone's account by
 * itself. See docs/architecture/settings.md §"Distinction MFA".
 */
export default function OrganizationSecurityPage() {
  const t = useT();
  const { hasPermission, user } = useAuth();
  // The MFA policy is an owner's decision (PUT /organizations/me/security-policy re-checks the role server-side).
  const canManage = hasPermission('organization.settings.manage') && user?.role === 'OWNER';
  const toast = useToast();
  const [confirmOn, setConfirmOn] = useState(false);
  const queryClient = useQueryClient();

  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });

  const updateRequireMfa = useMutation({
    mutationFn: (requireMfa: boolean) => apiFetch('/organizations/me/security-policy', { method: 'PUT', body: JSON.stringify({ requireMfa }) }),
    onSuccess: () => {
      toast.success(t('Politique mise à jour.'));
      queryClient.invalidateQueries({ queryKey: ['organization', 'me'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Mise à jour impossible')),
  });

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Sécurité')} description={t('Politiques de sécurité applicables à tous les membres de l’organisation.')} />

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800"><KeyRound size={17} className="text-slate-500 dark:text-slate-400" /></span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Exiger la MFA pour tous les membres')}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('Chaque membre sans MFA devra la configurer avant de continuer, sessions déjà ouvertes comprises. Les autres propriétaires sont prévenus de tout changement. N’active pas la MFA sur votre propre compte — voir Mon compte → Sécurité.')}</p>
              {!canManage && <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">{t('Seul un propriétaire de l’organisation peut modifier cette politique. Chaque changement est inscrit au journal d’audit.')}</p>}
            </div>
          </div>
          <label className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center">
            <input
              type="checkbox"
              checked={organization?.requireMfa ?? false}
              onChange={(e) => (e.target.checked ? setConfirmOn(true) : updateRequireMfa.mutate(false))}
              disabled={!canManage || updateRequireMfa.isPending}
              className="peer sr-only"
            />
            <span className="absolute inset-0 rounded-full bg-slate-200 dark:bg-slate-700 transition peer-checked:bg-violet-600 peer-disabled:opacity-50" />
            <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white dark:bg-slate-900 shadow transition peer-checked:translate-x-5" />
          </label>
        </div>
      </section>
      <ConfirmDialog
        open={confirmOn}
        onClose={() => setConfirmOn(false)}
        onConfirm={() => { setConfirmOn(false); updateRequireMfa.mutate(true); }}
        title={t('Rendre la double authentification obligatoire ?')}
        consequences={[
          t('Chaque membre sans MFA — vous compris si vous ne l’avez pas activée — sera déconnecté à sa prochaine action et devra la configurer en se reconnectant.'),
          t('Une application d’authentification (Microsoft Authenticator, Google Authenticator…) est nécessaire ; des codes de secours sont fournis.'),
          t('Les membres ne pourront plus désactiver leur MFA tant que la politique est active.'),
          t('Les autres propriétaires sont prévenus par notification et par e-mail.'),
        ]}
        confirmLabel={t('Rendre obligatoire')}
        tone="warning"
        pending={updateRequireMfa.isPending}
      />
    </div>
  );
}
