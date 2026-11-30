'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, EyeOff, Plus, RefreshCcw, UserCheck, X } from 'lucide-react';
import { tx, useT } from '../../../lib/i18n';
import { DirectorySyncDialog } from '../DirectorySyncDialog';
import { DirectorySelectionDialog } from '../DirectorySelectionDialog';
import { ProviderLogo } from '../provider-logos';
import type { DirectoryProvider } from '../directory-providers';
import { DirectoryConnectionRow } from './DirectoryConnectionRow';
import { ProviderMark } from './ProviderMark';
import { SectionHeader } from './SectionHeader';
import type { DirectoryProviderState } from './use-directory-provider';
import { panel, primaryButton, quietButton } from './ui';

const PRODUCT: Record<DirectoryProvider, { name: string; line: string }> = {
  microsoft: { name: 'Microsoft 365', line: tx('Entra ID · comptes de votre organisation') },
  google: { name: 'Google Workspace', line: tx('Annuaire · comptes de votre domaine') },
};

const PROMISES = [
  { icon: UserCheck, title: tx('Vous gardez la main'), text: tx('Se connecter n’importe personne : vous choisissez les collaborateurs à importer.') },
  { icon: RefreshCcw, title: tx('Des fiches à jour'), text: tx('Nom, adresse e-mail et départs sont repris automatiquement ensuite.') },
  { icon: EyeOff, title: tx('Lecture seule'), text: tx('Humely lit l’annuaire, jamais les e-mails, les fichiers ni les calendriers.') },
];

/**
 * The directories that import and update the organisation's collaborators. It adapts to what exists: with nothing connected it is an invitation
 * (why, what stays under control, one clear button); with connections it becomes the place to manage them, one block per provider.
 */
export function DirectoriesSection({ providers }: { providers: DirectoryProviderState[] }) {
  const t = useT();
  const [connectFor, setConnectFor] = useState<DirectoryProvider | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [reconnect, setReconnect] = useState<{ provider: DirectoryProvider; domain: string; key: number } | null>(null);

  const canManage = providers.some((p) => p.canManage);
  const loading = providers.some((p) => p.isLoading);
  const total = providers.reduce((sum, p) => sum + p.connections.length, 0);
  const notices = providers.filter((p) => p.notice);

  const addButton = canManage ? <button type="button" onClick={() => setConnectFor('microsoft')} className={primaryButton}><Plus size={16} aria-hidden />{t('Ajouter un annuaire')}</button> : undefined;

  return (
    <section id="integ-directories" aria-labelledby="integ-directories-title" className="space-y-5">
      <SectionHeader id="integ-directories-title" title={t('Annuaires des collaborateurs')} description={t('Importent vos collaborateurs et les tiennent à jour : nom, adresse e-mail et départs. Vous choisissez qui est importé.')} action={total > 0 ? addButton : undefined} />

      {notices.map((p) => p.notice && (
        <p key={p.provider} role="status" className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${p.notice.tone === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'}`}>
          {p.notice.tone === 'ok' ? <CheckCircle2 size={18} aria-hidden className="mt-0.5 shrink-0" /> : <AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0" />}
          <span className="min-w-0 flex-1">{p.notice.text}</span>
          <button type="button" onClick={p.dismissNotice} aria-label={t('Fermer ce message')} className="-m-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-violet-400"><X size={16} aria-hidden /></button>
        </p>
      ))}

      {loading && total === 0 ? (
        <div role="status" className={`${panel} h-40 animate-pulse motion-reduce:animate-none`}><span className="sr-only">{t('Chargement des annuaires…')}</span></div>
      ) : providers.some((p) => p.isError) && total === 0 ? (
        <div role="alert" className={`${panel} flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-slate-800 dark:text-slate-200`}>
          <span>{t('Impossible de charger les annuaires.')}</span>
          <button type="button" onClick={() => providers.forEach((p) => void p.refetch())} className={quietButton}>{t('Réessayer')}</button>
        </div>
      ) : total === 0 ? (
        <div className={`${panel} p-6 sm:p-8`}>
          <h3 className="text-xl font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Importez vos collaborateurs, ne les saisissez plus')}</h3>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Reliez l’annuaire de votre entreprise : Humely s’en sert pour savoir qui sont vos collaborateurs et qui est parti, sans manipulation de votre part.')}</p>
          <ul className="mt-6 grid gap-5 sm:grid-cols-3">
            {PROMISES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <Icon size={18} aria-hidden className="mt-0.5 shrink-0 text-violet-700 dark:text-violet-300" />
                <div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t(title)}</p><p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t(text)}</p></div>
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            {addButton ?? <p className="text-sm text-slate-600 dark:text-slate-400">{t('Un administrateur doit connecter un annuaire.')}</p>}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              <span className="text-slate-600 dark:text-slate-400">{t('Pour')}</span>
              <span className="inline-flex items-center gap-2 font-medium"><ProviderLogo provider="microsoft" size={18} />Microsoft 365</span>
              <span className="inline-flex items-center gap-2 font-medium"><ProviderLogo provider="google" size={18} />Google Workspace</span>
            </p>
          </div>
          {providers.some((p) => p.status?.configured === false) && (
            <p className="mt-4 text-[13px] text-slate-600 dark:text-slate-400">{providers.filter((p) => p.status?.configured === false).map((p) => PRODUCT[p.provider].name).join(' · ')} {t('n’est pas encore activé sur ce serveur.')}</p>
          )}
        </div>
      ) : (
        <div className={`${panel} divide-y divide-slate-100 dark:divide-slate-800`}>
          {providers.map((state) => {
            const product = PRODUCT[state.provider];
            const unavailable = state.status?.configured === false && state.connections.length === 0;
            return (
              <div key={state.provider} aria-labelledby={`prov-${state.provider}`} role="group">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                  <ProviderMark provider={state.provider} />
                  <div className="min-w-0 flex-1">
                    <h3 id={`prov-${state.provider}`} className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{product.name}</h3>
                    <p className="text-[13px] text-slate-600 dark:text-slate-400">{t(product.line)}</p>
                  </div>
                  {state.connections.length > 0 ? (
                    state.connections.length > 1 ? <p className="text-sm text-slate-700 dark:text-slate-300">{t('{count} annuaires connectés', { count: state.connections.length })}</p> : null
                  ) : unavailable ? (
                    <>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{t('Non activé sur ce serveur')}</p>
                      {state.canManage && <button type="button" onClick={() => setConnectFor(state.provider)} className={quietButton}>{t('En savoir plus')}</button>}
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{t('Non connecté')}</p>
                      {state.canManage && <button type="button" onClick={() => setConnectFor(state.provider)} className={quietButton}>{t('Connecter {name}', { name: product.name })}</button>}
                    </>
                  )}
                </div>
                {state.connections.length > 0 && (
                  <ul className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                    {state.connections.map((connection) => (
                      <DirectoryConnectionRow key={connection.id} state={state} connection={connection} onChoose={() => setPickerFor(connection.id)} onReconnect={() => setReconnect({ provider: state.provider, domain: connection.domain ?? connection.tenantName ?? '', key: Date.now() })} />
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!canManage && !loading && <p className="text-[13px] text-slate-600 dark:text-slate-400">{t('Seuls les administrateurs peuvent connecter un annuaire ou importer des collaborateurs.')}</p>}

      {connectFor && <DirectorySyncDialog key={`add-${connectFor}`} open onClose={() => setConnectFor(null)} initialProvider={connectFor} />}
      {reconnect && <DirectorySyncDialog key={`renew-${reconnect.key}`} open onClose={() => setReconnect(null)} initialProvider={reconnect.provider} initialDomain={reconnect.domain} />}
      <DirectorySelectionDialog open={pickerFor !== null} onClose={() => setPickerFor(null)} connections={providers.flatMap((p) => p.connections.map((c) => ({ ...c, provider: p.provider })))} initialConnectionId={pickerFor} />
    </section>
  );
}
