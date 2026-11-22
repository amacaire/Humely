'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Cloud, Server, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';
import { connectionHealth, toneChip, type ConnectionList } from '../../lib/sentinel';

/**
 * Sentinel's connections, shown beside the directory import. They are separate on purpose: Sentinel has its own Entra application with
 * security-report permissions, so connecting one never grants the other. This card only reads the same list as /sentinel/connections
 * (same query key, so a connection made there appears here at once) and links to where it is managed.
 * Hidden without the permission, and when the module is locked for the organisation (the API refuses the read).
 */
export function SentinelIntegrationCard() {
  const t = useT();
  const { hasPermission } = useAuth();
  const allowed = hasPermission('sentinel.view');
  const { data, isLoading, isError } = useQuery<ConnectionList>({
    queryKey: ['sentinel', 'connections'],
    queryFn: () => apiFetch('/sentinel/connections'),
    enabled: allowed,
    retry: false,
  });
  if (!allowed || isError) return null;

  const connections = data?.connections ?? [];
  return (
    <section aria-labelledby="sentinel-integration-title" className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300"><ShieldCheck size={22} aria-hidden /></span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-violet-700 dark:text-violet-300">{t('Sentinel · Sécurité des identités')}</p>
            <h2 id="sentinel-integration-title" className="mt-0.5 text-base font-bold text-slate-900 dark:text-slate-100">{t('Environnements observés')}</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{t('Lecture seule : comptes, MFA et rôles privilégiés. Cette connexion est distincte de l’import des collaborateurs ci-dessus et se gère dans Sentinel.')}</p>
          </div>
        </div>
        <Link href="/sentinel/connections" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
          {connections.length > 0 ? t('Gérer dans Sentinel') : t('Connecter dans Sentinel')}<ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      <div className="border-t border-slate-100 p-6 pt-4 dark:border-slate-800">
        {isLoading ? (
          <div role="status" className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">{t('Chargement…')}</span></div>
        ) : connections.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('Aucun environnement connecté à Sentinel pour le moment.')}</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {connections.map((c) => {
              const health = connectionHealth(c);
              const Kind = c.kind === 'ENTRA' ? Cloud : Server;
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 items-center gap-3">
                    <Kind size={18} aria-hidden className="shrink-0 text-slate-500" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{c.label}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{c.kind === 'ENTRA' ? `Microsoft 365 · ${c.tenantId ?? ''}` : `Active Directory${c.domainName ? ` · ${c.domainName}` : ''}`}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${toneChip(health.tone)}`}>{t(health.label)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
