'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AlertTriangle, Check, ClipboardCopy, ExternalLink, Wrench } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { useCopy } from '../marketing/password-tester/use-copy';
import type { DirectoryProvider } from './directory-providers';

export type OperatorSetup = { redirectUri: string; missingVariables?: string[] };

/** One technical value, ready to copy. The button says it worked (a check and « Copié », read out too) or that it did not, and the value stays selectable. */
function CopyRow({ value, label }: { value: string; label?: string }) {
  const t = useT();
  const { state, copy } = useCopy();
  return (
    <div className="mt-2">
      {label && <p className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-400">{label}</p>}
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pl-3 dark:border-slate-700 dark:bg-slate-900">
        <code className="min-w-0 flex-1 select-all break-all font-mono text-xs leading-5 text-slate-800 dark:text-slate-200">{value}</code>
        <button
          type="button"
          onClick={() => void copy(value)}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${state === 'copied' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : state === 'failed' ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'}`}
        >
          {state === 'copied' ? <Check size={14} strokeWidth={3} aria-hidden /> : <ClipboardCopy size={14} aria-hidden />}
          {state === 'copied' ? t('Copié') : state === 'failed' ? t('Copie impossible') : t('Copier')}
          <span className="sr-only" role="status">{state === 'copied' ? t('Valeur copiée dans le presse-papiers') : state === 'failed' ? t('La copie a échoué : sélectionnez la valeur et copiez-la à la main') : ''}</span>
        </button>
      </div>
    </div>
  );
}

function ExternalAction({ href, children }: { href: string; children: React.ReactNode }) {
  const t = useT();
  return (
    <a href={href} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">
      {children} <ExternalLink size={13} aria-hidden /><span className="sr-only">{t('(s’ouvre dans un nouvel onglet)')}</span>
    </a>
  );
}

/** Google refuses a plain-http callback except on localhost: said before the operator loses time on `redirect_uri_mismatch`. */
function insecureCallback(uri: string): boolean {
  try {
    const url = new URL(uri);
    return url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1';
  } catch {
    return false;
  }
}

type Step = { title: string; body: React.ReactNode };

function useSteps(provider: DirectoryProvider, setup: OperatorSetup): Step[] {
  const t = useT();
  const missing = new Set(setup.missingVariables ?? []);
  const variable = (name: string) => (
    <div key={name}>
      <CopyRow value={name} />
      {missing.has(name) && <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300"><AlertTriangle size={12} aria-hidden />{t('Absente du serveur pour le moment')}</p>}
    </div>
  );

  if (provider === 'google') {
    return [
      { title: t('Choisir le projet Google Cloud'), body: <><p>{t('Créez (ou choisissez) le projet de Humely dans la console Google Cloud.')}</p><ExternalAction href="https://console.cloud.google.com/">{t('Ouvrir la console Google Cloud')}</ExternalAction></> },
      { title: t('Activer l’API Admin SDK'), body: <><p>{t('Dans API et services, bibliothèque, activez :')}</p><CopyRow value="Admin SDK API" /><ExternalAction href="https://console.cloud.google.com/apis/library/admin.googleapis.com">{t('Ouvrir la page de l’API')}</ExternalAction></> },
      { title: t('Configurer l’écran de consentement'), body: <><p>{t('Type d’utilisateur Externe, avec un seul champ d’application sensible :')}</p><CopyRow value="https://www.googleapis.com/auth/admin.directory.user.readonly" /><p className="mt-2">{t('Ajoutez aussi les deux champs non sensibles')} <code className="font-mono text-xs">openid</code> {t('et')} <code className="font-mono text-xs">email</code>.</p><p className="mt-2 flex gap-2 text-xs leading-5 text-amber-900 dark:text-amber-200"><AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Le premier est « sensible » : publiez l’application et demandez sa validation par Google avant d’ouvrir l’accès à vos clients. D’ici là, les administrateurs voient un avertissement et le nombre d’utilisateurs est plafonné.')}</p><ExternalAction href="https://console.cloud.google.com/apis/credentials/consent">{t('Ouvrir l’écran de consentement')}</ExternalAction></> },
      { title: t('Créer l’identifiant OAuth « Application Web »'), body: <><p>{t('Ajoutez cette adresse dans « URI de redirection autorisés » (c’est celle que le serveur envoie réellement à Google) :')}</p><CopyRow value={setup.redirectUri} />{insecureCallback(setup.redirectUri) && <p className="mt-2 flex gap-2 text-xs leading-5 text-amber-900 dark:text-amber-200"><AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />{t('Google n’accepte une adresse en http que pour localhost. Utilisez une adresse https, ou définissez GOOGLE_WORKSPACE_REDIRECT_URI.')}</p>}<ExternalAction href="https://console.cloud.google.com/apis/credentials">{t('Ouvrir les identifiants')}</ExternalAction></> },
      { title: t('Renseigner le serveur et le redémarrer'), body: <><p>{t('Ajoutez ces deux variables à l’environnement de l’API, avec l’ID client et le secret fournis par Google, puis redémarrez l’API. Le secret ne s’affiche jamais ici et ne quitte jamais le serveur.')}</p>{variable('GOOGLE_WORKSPACE_CLIENT_ID')}{variable('GOOGLE_WORKSPACE_CLIENT_SECRET')}<p className="mt-2">{t('Rouvrez ensuite cette fenêtre : la connexion Google s’y activera d’elle-même.')}</p></> },
    ];
  }
  return [
    { title: t('Créer l’application dans Entra'), body: <><p>{t('Dans Inscriptions d’applications, Nouvelle inscription : nom Humely Directory Sync, types de comptes « Comptes dans un annuaire organisationnel quelconque (multilocataire) ».')}</p><ExternalAction href="https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade">{t('Ouvrir le portail Microsoft Entra')}</ExternalAction></> },
    { title: t('Déclarer l’adresse de retour'), body: <><p>{t('Authentification, Ajouter une plateforme, Web, puis collez cette URI de redirection (celle que le serveur envoie réellement à Microsoft) :')}</p><CopyRow value={setup.redirectUri} /></> },
    { title: t('Ajouter les permissions de lecture'), body: <><p>{t('Autorisations d’API, Microsoft Graph, Autorisations d’application :')}</p><CopyRow value="User.Read.All" label={t('Lire les collaborateurs')} /><CopyRow value="Organization.Read.All" label={t('Lire le nom de l’annuaire')} /><CopyRow value="RoleManagement.Read.Directory" label={t('Vérifier que la personne qui connecte l’annuaire en est administrateur')} /><p className="mt-2">{t('Autorisations déléguées : openid et profile (connexion de l’administrateur qui relie l’annuaire).')}</p><p className="mt-2">{t('Cliquez ensuite sur « Accorder le consentement administrateur » : toutes les lignes doivent passer en vert.')}</p></> },
    { title: t('Créer le secret client'), body: <><p>{t('Certificats et secrets, Nouveau secret client. Copiez immédiatement la colonne « Valeur » : elle ne sera plus jamais affichée.')}</p><p className="mt-1 text-xs text-amber-900 dark:text-amber-200">{t('Notez la date d’expiration : à l’échéance, les connexions échouent jusqu’au renouvellement.')}</p></> },
    { title: t('Renseigner le serveur et le redémarrer'), body: <><p>{t('Ajoutez ces deux variables à l’environnement de l’API, avec l’ID d’application et la valeur du secret, puis redémarrez l’API. Le secret ne s’affiche jamais ici.')}</p>{variable('MICROSOFT_CLIENT_ID')}{variable('MICROSOFT_CLIENT_SECRET')}</> },
  ];
}

/**
 * The one-time setup of the provider on the Humely server, as a checklist for the team that runs Humely. It is shown ONLY to platform administrators
 * (the existing `isPlatformAdmin` of the session): a client organisation never sees it and is never asked to configure Google Cloud or Entra.
 * Every value is copyable; the callback is the one the server really sends (status.setup); no secret is ever displayed or asked for.
 */
export function ServerSetupChecklist({ provider, setup }: { provider: DirectoryProvider; setup: OperatorSetup }) {
  const t = useT();
  const steps = useSteps(provider, setup);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const completed = steps.filter((_, index) => done[index]).length;

  return (
    <section aria-labelledby={`setup-${provider}`} className="rounded-2xl border border-dashed border-slate-300 p-4 dark:border-slate-600 sm:p-5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400"><Wrench size={12} aria-hidden />{t('Réservé à l’équipe Humely')}</p>
      <h3 id={`setup-${provider}`} className="mt-1 text-sm font-semibold text-slate-950 dark:text-slate-100">{provider === 'google' ? t('Activer Google Workspace sur ce serveur') : t('Activer Microsoft Entra ID sur ce serveur')}</h3>
      <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Une seule fois pour toute la plateforme. Les clients n’ont rien de tout cela à faire.')}</p>
      <div className="mt-3 flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={completed} aria-label={t('Progression de la configuration')}><div className="h-full rounded-full bg-violet-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(completed / steps.length) * 100}%` }} /></div>
        <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-400">{completed} / {steps.length}</span>
      </div>

      <ol className="mt-4">
        {steps.map((step, index) => {
          const checked = Boolean(done[index]);
          return (
            <li key={step.title} className="relative flex gap-3 pb-5 last:pb-0">
              {index < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[13px] top-8 w-px bg-slate-200 dark:bg-slate-700" />}
              <span aria-hidden className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${checked ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}>{checked ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
              <div className="min-w-0 flex-1 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-100">{step.title}</h4>
                  <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <input type="checkbox" checked={checked} onChange={() => setDone((value) => ({ ...value, [index]: !value[index] }))} className="h-4 w-4 accent-emerald-600" />
                    {t('Fait')}<span className="sr-only"> : {step.title}</span>
                  </label>
                </div>
                <div className="mt-1">{step.body}</div>
              </div>
            </li>
          );
        })}
      </ol>

      {provider === 'microsoft' && (
        <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">{t('Procédure détaillée, avec tous les liens et les erreurs courantes.')} <Link href="/settings/organization/integrations/microsoft-guide" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">{t('Mode opératoire complet')}</Link></p>
      )}
    </section>
  );
}
