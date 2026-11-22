'use client';

import { useState } from 'react';
import { Check, ClipboardCopy, ExternalLink } from 'lucide-react';
import { useT, type TFunction } from '../../lib/i18n';

const CONSOLE = 'https://console.cloud.google.com/apis/credentials';

function Copyable({ value }: { value: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the value stays visible */ }
  }
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 pl-3 dark:border-slate-800 dark:bg-slate-800">
      <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200">{value}</code>
      <button type="button" onClick={() => void copy()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:text-violet-700 dark:bg-slate-900 dark:text-slate-300">
        {copied ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}{copied ? t('Copié') : t('Copier')}
      </button>
    </div>
  );
}

const steps = (t: TFunction): Array<{ title: string; text: React.ReactNode }> => [
  { title: t('Projet Google Cloud'), text: <>{t('Créez (ou choisissez) le projet de Humely, puis activez l’API')} <strong>Admin SDK API</strong> {t('dans « API et services ».')}</> },
  { title: t('Écran de consentement'), text: <>{t('Type')} <strong>{t('Externe')}</strong>{t(', avec le seul champ d’application')} <code className="rounded bg-slate-100 px-1 text-[11px] dark:bg-slate-800">admin.directory.user.readonly</code> ({t('plus')} <code className="rounded bg-slate-100 px-1 text-[11px] dark:bg-slate-800">openid</code> {t('et')} <code className="rounded bg-slate-100 px-1 text-[11px] dark:bg-slate-800">email</code>). {t('Ce champ est « sensible » : publiez l’application et demandez sa validation par Google avant d’ouvrir l’accès à vos clients.')}</> },
  { title: t('Identifiant OAuth « Application Web »'), text: <>{t('Ajoutez cette adresse dans « URI de redirection autorisés » :')}</> },
  { title: t('Variables du serveur'), text: <>{t('Renseignez')} <code className="rounded bg-slate-100 px-1 text-[11px] dark:bg-slate-800">GOOGLE_WORKSPACE_CLIENT_ID</code> {t('et')} <code className="rounded bg-slate-100 px-1 text-[11px] dark:bg-slate-800">GOOGLE_WORKSPACE_CLIENT_SECRET</code>{t(', puis redémarrez l’API. Le secret ne quitte jamais le serveur.')}</> },
];

/** What the Humely platform operator does once, while the server has no Google OAuth client yet. Customers never configure anything in Google Cloud. */
export function GoogleSetupPanel({ redirectUri }: { redirectUri: string }) {
  const t = useT();
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <header className="border-b border-slate-100 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('Google Workspace n’est pas encore activé sur ce serveur')}</p>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Une seule configuration, faite par l’équipe qui exploite Humely, sert à toutes les organisations. Vos administrateurs Google n’auront ensuite qu’à autoriser l’accès.')}</p>
      </header>
      <ol className="space-y-4 p-5">
        {steps(t).map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[11px] font-bold text-white">{index + 1}</span>
            <div className="min-w-0 text-sm leading-6 text-slate-600 dark:text-slate-400">
              <p className="font-semibold text-slate-900 dark:text-slate-100">{step.title}</p>
              <p>{step.text}</p>
              {index === 2 && <Copyable value={redirectUri} />}
            </div>
          </li>
        ))}
      </ol>
      <footer className="border-t border-slate-100 px-5 py-3 dark:border-slate-800">
        <a href={CONSOLE} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('Ouvrir la console Google Cloud')} <ExternalLink size={12} aria-hidden /></a>
      </footer>
    </div>
  );
}
