'use client';

import Link from 'next/link';
import { ArrowRight, CircleHelp, FileSpreadsheet, Hourglass } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { ProviderLogo } from './provider-logos';
import { DIRECTORY_PROVIDERS, type DirectoryProvider } from './directory-providers';

/**
 * What a client administrator sees when the provider is not activated on the server: the fact, the reason, that nothing is expected from them,
 * and what they can do now. Calm and honest, with no connection button of any kind: there is nothing to connect to yet.
 */
export function ProviderUnavailable({ provider, alternative, onUseAlternative, onClose }: { provider: DirectoryProvider; alternative: DirectoryProvider | null; onUseAlternative: () => void; onClose: () => void }) {
  const t = useT();
  const name = DIRECTORY_PROVIDERS[provider].label;
  return (
    <div className="rounded-2xl bg-slate-50 p-5 dark:bg-slate-800/50 sm:p-6">
      <div className="flex items-start gap-4">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"><Hourglass size={20} /></span>
        <div className="min-w-0">
          <h3 className="flex items-start gap-2 text-base font-semibold text-slate-950 dark:text-slate-100"><span className="mt-1 shrink-0"><ProviderLogo provider={provider} size={18} /></span><span>{t('{provider} n’est pas encore activé', { provider: name })}</span></h3>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-700 dark:text-slate-300">{t('La connexion à {provider} est activée une seule fois par l’équipe Humely, pour toutes les organisations. Vous n’avez rien à configurer de votre côté, ni dans {where} ni ailleurs.', { provider: name, where: provider === 'google' ? 'Google Cloud' : 'Microsoft Entra' })}</p>
        </div>
      </div>

      <h4 className="mt-6 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('En attendant')}</h4>
      <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
        <li className="flex items-start gap-3 py-3">
          <FileSpreadsheet size={18} aria-hidden className="mt-0.5 shrink-0 text-slate-500" />
          <p className="text-sm leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-950 dark:text-slate-100">{t('Importer un fichier CSV')}</span><br />{t('Toujours disponible depuis la page Employés, avec votre offre.')}</p>
        </li>
        {alternative && (
          <li className="py-1">
            <button type="button" onClick={onUseAlternative} className="group flex min-h-14 w-full items-center gap-3 rounded-lg py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
              <ProviderLogo provider={alternative} size={18} />
              <span className="flex-1 text-sm leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-950 dark:text-slate-100">{t('Connecter {provider} à la place', { provider: alternative === 'microsoft' ? 'Microsoft Entra ID' : 'Google Workspace' })}</span><br />{t('Si votre organisation l’utilise aussi.')}</span>
              <ArrowRight size={16} aria-hidden className="text-slate-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </button>
          </li>
        )}
        <li className="py-1">
          <Link href="/help" onClick={onClose} className="group flex min-h-14 items-center gap-3 rounded-lg py-2 outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
            <CircleHelp size={18} aria-hidden className="shrink-0 text-slate-500" />
            <span className="flex-1 text-sm leading-5 text-slate-700 dark:text-slate-300"><span className="font-semibold text-slate-950 dark:text-slate-100">{t('Une question sur cette connexion ?')}</span><br />{t('Consultez le centre d’aide.')}</span>
            <ArrowRight size={16} aria-hidden className="text-slate-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Link>
        </li>
      </ul>
    </div>
  );
}
