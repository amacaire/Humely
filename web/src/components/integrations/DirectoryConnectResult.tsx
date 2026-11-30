'use client';

import Link from 'next/link';
import Image from 'next/image';
import { AlertTriangle, ArrowRight, Check, CircleX, Clock, ShieldAlert } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';
import { connectFailure, type ConnectFailure, type DirectoryReturn } from '../../lib/directory-connect';
import { connectMessage, DIRECTORY_PROVIDERS } from './directory-providers';
import { ProviderLogo } from './provider-logos';

const TITLES: Record<ConnectFailure, string> = {
  denied: tx('Autorisation refusée'),
  rights: tx('Ce compte ne peut pas autoriser l’accès'),
  unavailable: tx('Le fournisseur est momentanément indisponible'),
  already: tx('Cet annuaire est déjà relié'),
  expired: tx('La connexion a expiré'),
  setup: tx('Cette connexion n’est pas encore prête'),
  identifier: tx('L’identifiant n’a pas pu être vérifié'),
  other: tx('La connexion n’a pas abouti'),
};

const ADVICE: Record<ConnectFailure, { microsoft: string; google: string } | null> = {
  denied: { microsoft: tx('Rien n’a été lu ni enregistré. Relancez la connexion et acceptez l’accès demandé par Microsoft.'), google: tx('Rien n’a été lu ni enregistré. Relancez la connexion, acceptez l’accès demandé par Google et laissez cochée la case « Afficher les utilisateurs de votre domaine ».') },
  rights: { microsoft: tx('Demandez à un administrateur général de votre Microsoft 365 de lancer la connexion, ou de vous donner ce rôle.'), google: tx('Demandez à un super administrateur de votre Google Workspace de lancer la connexion, avec un compte de ce domaine.') },
  unavailable: { microsoft: tx('Ce n’est pas lié à votre configuration. Patientez quelques minutes, puis réessayez.'), google: tx('Ce n’est pas lié à votre configuration. Patientez quelques minutes, puis réessayez.') },
  already: null,
  expired: { microsoft: tx('Par sécurité, l’autorisation doit être donnée dans les 10 minutes. Il suffit de relancer la connexion.'), google: tx('Par sécurité, l’autorisation doit être donnée dans les 10 minutes. Il suffit de relancer la connexion.') },
  setup: null,
  identifier: { microsoft: tx('Vérifiez l’identifiant de l’annuaire, puis relancez la connexion.'), google: tx('Vérifiez le domaine saisi, puis relancez la connexion.') },
  other: { microsoft: tx('Réessayez. Si le problème persiste, consultez le centre d’aide.'), google: tx('Réessayez. Si le problème persiste, consultez le centre d’aide.') },
};

/**
 * What the administrator finds when they come back from Microsoft or Google: the connection worked (and what comes next), or it did not (why, in
 * words, and what to do). Built only from the codes the API puts in the return address: no provider message ever reaches the screen.
 */
export function DirectoryConnectResult({ result, canChoose, onChooseUsers, onRetry, onClose }: { result: DirectoryReturn; canChoose: boolean; onChooseUsers: () => void; onRetry: () => void; onClose: () => void }) {
  const t = useT();
  const info = DIRECTORY_PROVIDERS[result.provider];

  if (result.outcome !== 'error') {
    const renewed = result.outcome === 'renewed';
    return (
      <div className="pt-fade mx-auto max-w-lg py-4 text-center" role="status">
        <div className="flex items-center justify-center gap-3" aria-hidden>
          <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-slate-600 dark:bg-slate-900"><ProviderLogo provider={result.provider} size={26} /></span>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white"><Check size={15} strokeWidth={3} /></span>
          <Image src="/brand/humely-app-icon.svg" alt="" width={48} height={48} unoptimized className="h-12 w-12 rounded-xl border border-slate-200 dark:border-slate-600" />
        </div>
        <h3 className="mt-5 text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{renewed ? t('L’autorisation est renouvelée') : t('Votre annuaire {provider} est relié à Humely', { provider: info.label })}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-700 dark:text-slate-300">{renewed ? t('La synchronisation reprend normalement. Aucun collaborateur n’a été modifié par ce renouvellement.') : t('Humely peut maintenant lire la liste de vos collaborateurs. Rien n’est importé tant que vous n’avez pas choisi qui.')}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!renewed && canChoose && (
            <button type="button" data-autofocus onClick={onChooseUsers} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{t('Choisir les collaborateurs à importer')}<ArrowRight size={15} aria-hidden /></button>
          )}
          <button type="button" data-autofocus={renewed || !canChoose ? '' : undefined} onClick={onClose} className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{renewed || !canChoose ? t('Terminer') : t('Plus tard')}</button>
        </div>
      </div>
    );
  }

  const kind = connectFailure(result.code);
  const advice = ADVICE[kind];
  const Icon = kind === 'unavailable' || kind === 'expired' ? Clock : kind === 'rights' ? ShieldAlert : kind === 'denied' || kind === 'other' || kind === 'identifier' ? CircleX : AlertTriangle;
  const retry = kind !== 'already' && kind !== 'setup';
  return (
    <div className="pt-fade mx-auto max-w-lg py-4" role="alert">
      <div className="flex items-start gap-4">
        <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"><Icon size={20} /></span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-950 dark:text-slate-100">{t(TITLES[kind])}</h3>
          <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">{connectMessage(result.provider, result.code)}</p>
          {advice && <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">{t(advice[result.provider])}</p>}
          {kind === 'already' && <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300"><Link href="/settings/organization/integrations" onClick={onClose} className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{t('Voir les annuaires reliés')}</Link></p>}
          {kind === 'setup' && <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300"><Link href="/help" onClick={onClose} className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{t('Consulter le centre d’aide')}</Link></p>}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-3 sm:pl-[60px]">
        {retry && <button type="button" data-autofocus onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{t('Réessayer')}</button>}
        <button type="button" data-autofocus={retry ? undefined : ''} onClick={onClose} className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{t('Fermer')}</button>
      </div>
    </div>
  );
}
