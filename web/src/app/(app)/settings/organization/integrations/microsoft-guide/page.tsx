"use client";

import Link from 'next/link';
import { ArrowLeft, Cloud, ShieldCheck } from 'lucide-react';
import { useT } from '../../../../../../lib/i18n';

const REDIRECT_PATH = '/api/v1/integrations/microsoft/callback';

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">{n}</span>
      <div className="min-w-0 space-y-2">
        <p className="font-semibold text-slate-900 dark:text-slate-100">{title}</p>
        <div className="space-y-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{children}</div>
      </div>
    </li>
  );
}

/** A whole sentence stays one translatable text: <b>…</b> is bold, <c>…</c> is code. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/(<b>.*?<\/b>|<c>.*?<\/c>)/g).map((part, i) => (part.startsWith('<b>') ? <strong key={i}>{part.slice(3, -4)}</strong> : part.startsWith('<c>') ? <Code key={i}>{part.slice(3, -4)}</Code> : part))}</>;
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="break-all rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 dark:text-slate-200">{children}</code>;
}

/** Complete, step-by-step procedure for connecting a Microsoft 365 directory, in two parts. */
export default function MicrosoftGuidePage() {
  const t = useT();
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <Link href="/settings/organization/integrations" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{t('Retour aux intégrations')}</Link>

      <header className="space-y-3">
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-sky-700"><Cloud size={15} aria-hidden />{t('Mode opératoire')}</p>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Connecter Microsoft 365')}</h2>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Ce guide comporte deux parties. La première se fait une seule fois pour toute la plateforme. La seconde se fait pour chaque organisation qui souhaite importer ses collaborateurs.')}</p>
      </header>

      <section aria-labelledby="part-platform" className="space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div>
          <h3 id="part-platform" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('Partie 1 · Configurer l’application Humely dans Microsoft Entra')}</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400"><Rich text={t('Une seule fois, par l’équipe qui exploite Humely. Ces valeurs servent à toutes les organisations clientes. Il faut un compte Microsoft Entra avec le rôle <b>Administrateur d’application</b> ou supérieur.')} /></p>
        </div>
        <ol className="space-y-6">
          <Step n={1} title={t('Ouvrir l’enregistrement d’application')}>
            <p><Rich text={t('Connectez-vous au <b>Microsoft Entra admin center</b>, puis allez dans <b>Applications → Inscriptions d’applications</b> (App registrations) et cliquez sur <b>Nouvelle inscription</b>.')} /></p>
          </Step>
          <Step n={2} title={t('Nommer l’application et choisir les types de comptes')}>
            <p><Rich text={t('Nom : par exemple <c>Humely Directory Sync</c>.')} /></p>
            <p><Rich text={t('Types de comptes pris en charge : <b>Comptes dans un annuaire organisationnel quelconque (n’importe quel tenant Microsoft Entra ID – multilocataire)</b>. Ce choix est indispensable, sinon les autres organisations ne pourront pas se connecter.')} /></p>
          </Step>
          <Step n={3} title={t('Déclarer l’adresse de retour')}>
            <p><Rich text={t('Dans la section <b>URI de redirection</b>, choisissez la plateforme <b>Web</b> et saisissez l’adresse de retour de votre environnement :')} /></p>
            <p><Code>{`${t('{adresse de l’API Humely}')}${REDIRECT_PATH}`}</Code></p>
            <p>{t('En local :')} <Code>{`http://localhost:3001${REDIRECT_PATH}`}</Code>{t('. Cette adresse doit correspondre exactement à')} <Code>MICROSOFT_REDIRECT_URI</Code>.</p>
          </Step>
          <Step n={4} title={t('Copier l’identifiant d’application')}>
            <p><Rich text={t('Sur la page de vue d’ensemble de l’application, copiez <b>ID d’application (client)</b>. Il sera la valeur de <c>MICROSOFT_CLIENT_ID</c>.')} /></p>
          </Step>
          <Step n={5} title={t('Créer le secret client')}>
            <p><Rich text={t('Allez dans <b>Certificats et secrets → Nouveau secret client</b>, choisissez une durée, puis <b>copiez immédiatement la valeur</b> (pas l’ID du secret). Elle n’est plus affichée ensuite. Elle sera la valeur de <c>MICROSOFT_CLIENT_SECRET</c>.')} /></p>
            <p className="text-amber-800">{t('Notez la date d’expiration : à l’échéance, les connexions échoueront jusqu’au renouvellement du secret.')}</p>
          </Step>
          <Step n={6} title={t('Ajouter les permissions de lecture')}>
            <p><Rich text={t('Allez dans <b>Autorisations d’API → Ajouter une autorisation → Microsoft Graph → Autorisations d’application</b>, puis cochez :')} /></p>
            <ul className="list-disc space-y-1 pl-5"><li><Code>User.Read.All</Code>{t(' : lire les utilisateurs (nom, adresse, état du compte).')}</li><li><Code>Organization.Read.All</Code>{t(' : lire le nom de l’annuaire.')}</li><li><Code>RoleManagement.Read.Directory</Code>{t(' : vérifier que la personne qui relie l’annuaire en est administrateur générale ou de rôle privilégié.')}</li></ul>
            <p><Rich text={t('Ne cochez rien d’autre : aucune lecture de messagerie, de fichiers ou de calendriers n’est nécessaire.')} /></p>
          </Step>
          <Step n={7} title={t('Renseigner la configuration de l’API Humely')}>
            <p><Rich text={t('Dans la configuration de l’API (fichier <c>api/.env</c>), renseignez :')} /></p>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-[12px] leading-5 text-slate-100">{`MICROSOFT_CLIENT_ID=${t('<ID d’application copié à l’étape 4>')}
MICROSOFT_CLIENT_SECRET=${t('<valeur du secret copiée à l’étape 5>')}`}</pre>
            <p><Rich text={t('Puis redémarrez l’API. Le bouton « Se connecter avec Microsoft 365 » devient alors actif.')} /></p>
          </Step>
        </ol>
      </section>

      <section aria-labelledby="part-client" className="space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div>
          <h3 id="part-client" className="text-lg font-bold text-slate-900 dark:text-slate-100">{t('Partie 2 · Connecter l’annuaire de votre organisation')}</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('À faire une fois, par un administrateur de votre organisation Humely, avec un compte administrateur Microsoft 365.')}</p>
        </div>
        <ol className="space-y-6">
          <Step n={1} title={t('Trouver l’identifiant de votre annuaire')}>
            <p><Rich text={t('Dans le <b>Microsoft Entra admin center</b>, ouvrez <b>Vue d’ensemble</b> de votre organisation. Copiez <b>ID de l’annuaire (tenant)</b>. C’est un identifiant de la forme <c>xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx</c>.')} /></p>
          </Step>
          <Step n={2} title={t('Ouvrir la fenêtre de connexion dans Humely')}>
            <p><Rich text={t('Allez dans <b>Paramètres → Organisation → Intégrations</b>, puis cliquez sur <b>Ajouter un annuaire</b>, et restez sur l’onglet <b>Microsoft Entra ID</b>.')} /></p>
          </Step>
          <Step n={3} title={t('Saisir l’identifiant et lancer la connexion')}>
            <p><Rich text={t('Collez l’identifiant de l’annuaire dans le champ prévu, puis cliquez sur <b>Se connecter avec Microsoft 365</b>. Le bouton reste grisé tant que le format n’est pas correct.')} /></p>
          </Step>
          <Step n={4} title={t('Accepter l’autorisation d’un administrateur')}>
            <p><Rich text={t('Vous arrivez sur la page de connexion Microsoft. Connectez-vous avec un compte <b>administrateur</b> de votre organisation, puis acceptez les permissions demandées (lecture des utilisateurs et du nom de l’annuaire). Humely ne reçoit ni mot de passe ni message.')} /></p>
          </Step>
          <Step n={5} title={t('Revenir dans Humely')}>
            <p><Rich text={t('Vous êtes redirigé vers Humely avec la mention « Microsoft 365 est connecté ». Vous pouvez alors importer vos collaborateurs : bouton <b>Importer depuis Microsoft 365</b> sur la page des employés, ou <b>Synchroniser</b> dans la liste des annuaires.')} /></p>
          </Step>
        </ol>
        <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"><ShieldCheck size={17} aria-hidden className="mt-0.5 shrink-0" /><p>{t('Vous pouvez déconnecter l’annuaire à tout moment. Les collaborateurs déjà importés restent dans Humely. Pour le détail des données lues, voir la fenêtre de connexion.')}</p></div>
      </section>

      <section aria-labelledby="troubleshoot" className="space-y-3 rounded-2xl bg-slate-50 dark:bg-slate-800 p-6 text-sm text-slate-700 dark:text-slate-300">
        <h3 id="troubleshoot" className="font-bold text-slate-900 dark:text-slate-100">{t('En cas de problème')}</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li><Rich text={t('<b>Le bouton reste grisé</b> : la plateforme n’est pas encore configurée (partie 1), ou le format de l’identifiant est incorrect.')} /></li>
          <li><Rich text={t('<b>« Un administrateur doit autoriser »</b> : la connexion a été faite avec un compte qui n’est pas administrateur, ou l’autorisation a été refusée. Recommencez avec un administrateur.')} /></li>
          <li><Rich text={t('<b>« Cet annuaire est déjà relié »</b> : l’annuaire est déjà connecté à une autre organisation Humely.')} /></li>
          <li><Rich text={t('<b>« Le secret a expiré »</b> (côté plateforme) : créez un nouveau secret client dans Entra et mettez à jour la configuration.')} /></li>
        </ul>
      </section>
    </div>
  );
}
