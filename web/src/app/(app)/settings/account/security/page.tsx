"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch, type AuthUser } from '../../../../../lib/api';
import { useT } from '../../../../../lib/i18n';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { HelpLink } from '../../../../../components/help/HelpLink';
import { PasswordSection } from '../../../../../components/account-security/PasswordSection';
import { TwoFactorSection } from '../../../../../components/account-security/TwoFactorSection';

/**
 * Personal account security: your own password and your own second factor. Never the organization's policy (« exiger la double authentification pour
 * tous les membres »): that is Configuration → Sécurité, a different resource (organizations.requireMfa, not users.mfaEnabled).
 * See docs/architecture/settings.md §"Distinction MFA". The screens are in components/account-security/, the rules in lib/account-security.ts.
 */
export default function AccountSecurityPage() {
  const t = useT();
  const { data: me, isError, refetch } = useQuery<AuthUser>({ queryKey: ['auth', 'me'], queryFn: () => apiFetch('/auth/me') });
  const mfaEnabled = me?.mfaEnabled === undefined ? (me ? false : undefined) : me.mfaEnabled;

  return (
    <div className="space-y-5">
      <SettingsPageHeader title={t('Sécurité')} description={t('Gérez votre mot de passe et les protections de votre compte personnel.')} actions={<HelpLink slug="securiser-compte" label={t('Guide : sécuriser votre compte')} />} />
      <PasswordSection email={me?.email} twoFactorOn={mfaEnabled} onChanged={() => undefined} />
      <TwoFactorSection mfaEnabled={mfaEnabled} failed={isError} onRetry={() => void refetch()} />
      <p className="px-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{t('Ces réglages ne concernent que votre compte personnel. Les règles de sécurité de l’organisation se règlent dans la Configuration.')}</p>
    </div>
  );
}
