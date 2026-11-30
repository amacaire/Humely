'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ChevronDown, Lock, Server, ShieldCheck } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { currentLocale, useT } from '../../../lib/i18n';
import { environmentState } from '../../../lib/integrations-status';
import type { Connection, ConnectionList } from '../../../lib/sentinel';
import { MicrosoftLogo } from '../provider-logos';
import { IntegrationStatus } from './IntegrationStatus';
import { SectionHeader } from './SectionHeader';
import { panel, quietButton } from './ui';

const formatDate = (iso: string) => new Date(iso).toLocaleString(currentLocale(), { dateStyle: 'short', timeStyle: 'short' });

/** The identifier of a tenant is long and technical: it stays reachable (full in the detail) but never leads the row. A domain name is read whole. */
const shortId = (id: string) => (id.length > 13 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id);

function EnvironmentRow({ connection }: { connection: Connection }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const state = environmentState(connection);
  const isEntra = connection.kind === 'ENTRA';
  const identifier = isEntra ? connection.tenantId : connection.domainName;
  const hasDetail = state.gaps.length > 0 || state.missingPermissions.length > 0;
  const detailId = `env-detail-${connection.id}`;

  return (
    <li id={`env-${connection.id}`} className="scroll-mt-28 px-5 py-4">
      <div className="grid gap-x-6 gap-y-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_auto] md:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
            {isEntra ? <MicrosoftLogo size={18} /> : <Server size={17} className="text-slate-600 dark:text-slate-300" />}
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-semibold text-slate-950 dark:text-slate-100">{connection.label}</h3>
            <p className="text-[13px] text-slate-600 dark:text-slate-400">
              {isEntra ? t('Microsoft 365 · Entra ID') : t('Active Directory')}
              {identifier && <span title={identifier} className="ml-1.5 font-mono text-xs [overflow-wrap:anywhere]">· {isEntra ? shortId(identifier) : identifier}</span>}
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <IntegrationStatus tone={state.tone} label={state.label} />
          <p className="mt-0.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{state.detail}</p>
        </div>

        <p className="text-[13px] text-slate-600 md:text-right dark:text-slate-400">
          {connection.lastSuccessAt ? <>{t('Dernière collecte réussie')}<br className="hidden md:block" /><span className="md:hidden"> : </span><span className="font-medium text-slate-800 dark:text-slate-200">{formatDate(connection.lastSuccessAt)}</span></> : t('Pas encore de collecte')}
        </p>
      </div>

      {hasDetail && (
        <div className="mt-2 md:pl-12">
          <button type="button" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen((value) => !value)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 -ml-2 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10">
            {open ? t('Masquer le détail') : t('Voir ce qui manque')}<ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
          </button>
          {open && (
            <div id={detailId} className="hub-reveal mt-1 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
              {state.gaps.length > 0 && (
                <ul className="space-y-1.5 text-sm">
                  {state.gaps.map((gap) => <li key={gap.key} className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-slate-900 dark:text-slate-100">{gap.label}</span><span className="text-slate-600 dark:text-slate-400">{gap.status}</span></li>)}
                </ul>
              )}
              {state.missingPermissions.length > 0 && (
                <div className={state.gaps.length > 0 ? 'mt-4 border-t border-slate-200 pt-3 dark:border-slate-700' : ''}>
                  <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Permissions de lecture non accordées')}</p>
                  <p className="mt-1 font-mono text-xs leading-5 text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300">{state.missingPermissions.join(' · ')}</p>
                </div>
              )}
              {identifier && <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">{isEntra ? t('Identifiant de l’annuaire') : t('Domaine')} : <span className="select-all font-mono text-slate-800 [overflow-wrap:anywhere] dark:text-slate-200">{identifier}</span></p>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * What Sentinel observes. It is a SEPARATE connection from the directories (its own Entra application, security-report permissions, read-only):
 * the section says so, lists each observed environment with its state in words, and sends to Sentinel for everything that changes it.
 */
export function IdentitySecuritySection({ query, canManage }: { query: UseQueryResult<ConnectionList>; canManage: boolean }) {
  const t = useT();
  const connections = query.data?.connections ?? [];

  return (
    <section id="integ-security" aria-labelledby="integ-security-title" className="space-y-5">
      <SectionHeader
        id="integ-security-title"
        title={t('Sécurité des identités')}
        description={t('Observez les comptes, les méthodes MFA et les rôles privilégiés de vos environnements connectés.')}
        action={<Link href="/sentinel/connections" className={quietButton}>{connections.length > 0 ? t('Gérer dans Sentinel') : t('Connecter dans Sentinel')}<ArrowRight size={16} aria-hidden /></Link>}
      >
        <p className="mt-3 flex items-start gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
          <Lock size={15} aria-hidden className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />
          <span><strong className="font-semibold text-slate-950 dark:text-slate-100">{t('Lecture seule.')}</strong> {t('Humely observe : il ne modifie ni vos comptes ni vos paramètres de sécurité. Cette connexion est distincte de l’import des collaborateurs.')}</span>
        </p>
      </SectionHeader>

      <div className={panel}>
        {query.isLoading ? (
          <div role="status" className="m-5 h-16 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">{t('Chargement des environnements…')}</span></div>
        ) : query.isError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-slate-800 dark:text-slate-200">
            <span>{t('Impossible de charger les environnements observés.')}</span>
            <button type="button" onClick={() => void query.refetch()} className={quietButton}>{t('Réessayer')}</button>
          </div>
        ) : connections.length === 0 ? (
          <div className="flex items-start gap-4 px-5 py-6">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"><ShieldCheck size={19} /></span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{t('Aucun environnement observé')}</p>
              <p className="mt-0.5 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">{canManage ? t('Connectez un annuaire Microsoft 365 ou un Active Directory dans Sentinel pour observer son niveau de sécurité.') : t('Un administrateur peut connecter un annuaire Microsoft 365 ou un Active Directory dans Sentinel.')}</p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {connections.map((connection) => <EnvironmentRow key={connection.id} connection={connection} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
