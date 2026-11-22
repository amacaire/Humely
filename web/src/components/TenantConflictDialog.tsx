"use client";

import { RefreshCw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useAuth } from '../lib/auth-context';
import { useT } from '../lib/i18n';

/**
 * Shown when another tab switched the shared session to a different organisation (lib/tenant-conflict.ts, or a 409 TENANT_MISMATCH from the API).
 * This tab still displays the previous client, so it is paused — nothing behind this layer can be clicked — until it is reloaded onto the
 * organisation the session is really in. It cannot be dismissed: continuing would act on a client the person is not looking at.
 */
export function TenantConflictDialog({ organizationName }: { organizationName?: string }) {
  const t = useT();
  const { tenantConflict } = useAuth();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (tenantConflict) button.current?.focus(); }, [tenantConflict]);
  if (!tenantConflict) return null;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
      <div role="alertdialog" aria-modal="true" aria-labelledby="tenant-conflict-title" aria-describedby="tenant-conflict-text" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <h2 id="tenant-conflict-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{t('L’organisation a changé dans un autre onglet')}</h2>
        <p id="tenant-conflict-text" className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          {organizationName
            ? <>{t('Cet onglet affichait')} <strong className="font-semibold">« {organizationName} »</strong>{t(', mais votre session est maintenant sur une autre. Par sécurité, rien ne peut plus être fait ici : une action serait appliquée à la mauvaise organisation.')}</>
            : t('Cet onglet affichait une autre organisation, mais votre session est maintenant sur une autre. Par sécurité, rien ne peut plus être fait ici : une action serait appliquée à la mauvaise organisation.')}
        </p>
        <button ref={button} type="button" onClick={() => window.location.reload()} className="mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500">
          <RefreshCw size={15} aria-hidden />{t('Recharger cet onglet')}
        </button>
      </div>
    </div>
  );
}
