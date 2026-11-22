"use client";

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { HelpLink } from '../../../../../components/help/HelpLink';
import { tx, useT } from '../../../../../lib/i18n';

type EmailDomain = { domain: string; status: 'NOT_CONFIGURED' | 'PENDING' | 'VERIFIED' | 'FAILED'; verifiedAt: string | null } | null;

const domainStatusLabels: Record<string, string> = { NOT_CONFIGURED: tx('Non configuré'), PENDING: tx('En attente de vérification'), VERIFIED: tx('Vérifié'), FAILED: tx('Échec de vérification') };

/** The organization's sending domain (never a personal setting) — used to verify real campaigns
 * before launch. Uses the existing email_domains model (onboarding/email-domains.service.ts). */
export default function OrganizationDomainsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const queryClient = useQueryClient();

  const { data: emailDomain } = useQuery<EmailDomain>({ queryKey: ['email-domain'], queryFn: () => apiFetch('/onboarding/email-domain') });

  const [domain, setDomain] = useState('');
  const [dnsRecord, setDnsRecord] = useState<{ name: string; value: string } | null>(null);
  const [error, setError] = useState('');

  const registerDomain = useMutation({
    mutationFn: () => apiFetch<{ dnsRecord: { name: string; value: string } }>('/onboarding/email-domain', { method: 'POST', body: JSON.stringify({ domain }) }),
    onSuccess: (result) => { setDnsRecord(result.dnsRecord); queryClient.invalidateQueries({ queryKey: ['email-domain'] }); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : t('Enregistrement impossible')),
  });

  const verifyDomain = useMutation({
    mutationFn: () => apiFetch('/onboarding/email-domain/verify', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['email-domain'] }),
    onError: (cause) => setError(cause instanceof Error ? cause.message : t('Vérification impossible')),
  });

  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Domaines')} description={t('Domaine d’envoi vérifié pour vos campagnes de simulation.')} actions={<HelpLink slug="delivrabilite-simulations" label={t('Guide : faire arriver vos simulations')} />} />
      {error && <p className="text-sm text-rose-600">{error}</p>}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 p-4">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{emailDomain?.domain ?? t('Aucun domaine configuré')}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t(domainStatusLabels[emailDomain?.status ?? 'NOT_CONFIGURED'])}</p>
        </div>
        {canManage && (
          <div className="mt-4 flex flex-wrap gap-3">
            <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder={t('exemple.fr')} className="min-w-[200px] flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm" />
            <button onClick={() => domain.trim() && registerDomain.mutate()} className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white">{t('Enregistrer le domaine')}</button>
            {emailDomain?.domain && <button onClick={() => verifyDomain.mutate()} disabled={verifyDomain.isPending} className="rounded-lg border border-slate-200 dark:border-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('Vérifier')}</button>}
          </div>
        )}
        {dnsRecord && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            <p className="font-semibold">{t('Ajoutez cet enregistrement TXT à votre zone DNS :')}</p>
            <p className="mt-2 font-mono">{dnsRecord.name}</p>
            <p className="mt-1 font-mono break-all">{dnsRecord.value}</p>
          </div>
        )}
      </section>
    </div>
  );
}
