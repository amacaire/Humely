'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { apiFetchNullable } from '../../lib/api-nullable';
import { useAuth } from '../../lib/auth-context';
import { EMAIL_DOMAIN_KEY, fetchEmailDomain } from '../../lib/email-domain';
import { useLocale, useT } from '../../lib/i18n';
import { simulationStatus, type SimulationFacts, type SimulationStepId } from '../../lib/simulations-status';
import { activeSettingsItem, type SettingsNavItem } from '../settings/settings-nav';
import { IntegrationStatusLine } from './StatusLine';

const STEP_OF_HREF: Record<string, SimulationStepId> = {
  '/settings/smtp': 'smtp',
  '/settings/organization/domains': 'domain',
  '/settings/report-button': 'report',
  '/settings/learning': 'learning',
};
const quiet = { staleTime: 60_000, retry: false, refetchOnWindowFocus: false } as const;

/**
 * The tabs of Configuration › Simulations. Each tab carries what its page says about itself — « Prêt · testé le 6 oct. », « Vérifié », « Aucun signalement reçu » —
 * so that the whole chain (the server, the domain, the button, the page the collaborator reads) can be read from any of the four pages, without opening them.
 * The facts come from the same queries as the pages (same keys): opening a page after this has read it costs nothing. A fact that cannot be read gives no line.
 */
export function SimulationTabs({ label, pages }: { label: string; pages: SettingsNavItem[] }) {
  const t = useT();
  const locale = useLocale();
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const active = activeSettingsItem(pathname)?.href;
  const manage = hasPermission('organization.settings.manage');

  const smtp = useQuery({ queryKey: ['smtp-config'], queryFn: () => apiFetchNullable<{ lastTestStatus: 'UNTESTED' | 'SUCCESS' | 'FAILED'; lastTestedAt: string | null }>('/settings/smtp'), enabled: hasPermission('smtp.view'), ...quiet });
  const domain = useQuery({ queryKey: EMAIL_DOMAIN_KEY, queryFn: fetchEmailDomain, enabled: manage, ...quiet });
  const reports = useQuery<Array<{ source: string; createdAt: string }>>({ queryKey: ['report-button', 'reports'], queryFn: () => apiFetch('/report-button/reports'), enabled: hasPermission('reports.view'), ...quiet });
  const learning = useQuery<NonNullable<SimulationFacts['learning']>>({ queryKey: ['learning-settings'], queryFn: () => apiFetch('/settings/learning'), enabled: manage, ...quiet });

  const facts: SimulationFacts = {
    smtp: smtp.isSuccess ? smtp.data ?? null : undefined,
    domain: domain.isSuccess ? domain.data ?? null : undefined,
    reports: reports.isSuccess ? reports.data.filter((r) => r.source === 'OUTLOOK' || r.source === 'GMAIL').map((r) => r.createdAt) : undefined,
    learning: learning.isSuccess ? learning.data : undefined,
  };
  const shortDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  if (pages.length < 2) return null;

  return (
    <nav aria-label={t('Pages de {section}', { section: label })} className="-mb-px flex gap-1 overflow-x-auto">
      {pages.map((page) => {
        const current = page.href === active;
        const status = STEP_OF_HREF[page.href] ? simulationStatus(STEP_OF_HREF[page.href], facts, shortDate) : null;
        return (
          <Link
            key={page.href}
            href={page.href}
            aria-current={current ? 'page' : undefined}
            className={`flex min-h-[3.75rem] shrink-0 flex-col justify-center border-b-2 px-3.5 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 ${current ? 'border-violet-600 dark:border-violet-400' : 'border-transparent hover:border-slate-300 dark:hover:border-slate-600'}`}
          >
            <span className={`text-sm font-semibold ${current ? 'text-violet-700 dark:text-violet-300' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100'}`}>{t(page.label)}</span>
            {status && <IntegrationStatusLine tone={status.tone} text={status.text} />}
          </Link>
        );
      })}
    </nav>
  );
}
