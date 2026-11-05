import Link from 'next/link';
import { ArrowLeft, Cloud, ShieldCheck } from 'lucide-react';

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

function Code({ children }: { children: React.ReactNode }) {
  return <code className="break-all rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[12px] text-slate-800 dark:text-slate-200">{children}</code>;
}

/** Complete, step-by-step procedure for connecting a Microsoft 365 directory, in two parts. */
export default function MicrosoftGuidePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-10">
      <Link href="/settings/organization/integrations" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Retour aux intégrations</Link>

      <header className="space-y-3">
        <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-sky-700"><Cloud size={15} aria-hidden />Mode opératoire</p>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Connecter Microsoft 365</h2>
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">Ce guide comporte deux parties. La première se fait une seule fois pour toute la plateforme. La seconde se fait pour chaque organisation qui souhaite importer ses collaborateurs.</p>
      </header>

      <section aria-labelledby="part-platform" className="space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div>
          <h3 id="part-platform" className="text-lg font-bold text-slate-900 dark:text-slate-100">Partie 1 · Configurer l’application Humely dans Microsoft Entra</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Une seule fois, par l’équipe qui exploite Humely. Ces valeurs servent à toutes les organisations clientes. Il faut un compte Microsoft Entra avec le rôle <strong>Administrateur d’application</strong> ou supérieur.</p>
        </div>
        <ol className="space-y-6">
          <Step n={1} title="Ouvrir l’enregistrement d’application">
            <p>Connectez-vous au <strong>Microsoft Entra admin center</strong>, puis allez dans <strong>Applications → Inscriptions d’applications</strong> (App registrations) et cliquez sur <strong>Nouvelle inscription</strong>.</p>
          </Step>
          <Step n={2} title="Nommer l’application et choisir les types de comptes">
            <p>Nom : par exemple <Code>Humely Directory Sync</Code>.</p>
            <p>Types de comptes pris en charge : <strong>Comptes dans un annuaire organisationnel quelconque (n’importe quel tenant Microsoft Entra ID – multilocataire)</strong>. Ce choix est indispensable, sinon les autres organisations ne pourront pas se connecter.</p>
          </Step>
          <Step n={3} title="Déclarer l’adresse de retour">
            <p>Dans la section <strong>URI de redirection</strong>, choisissez la plateforme <strong>Web</strong> et saisissez l’adresse de retour de votre environnement :</p>
            <p><Code>{`{adresse de l’API Humely}${REDIRECT_PATH}`}</Code></p>
            <p>En local : <Code>{`http://localhost:3001${REDIRECT_PATH}`}</Code>. Cette adresse doit correspondre exactement à <Code>MICROSOFT_REDIRECT_URI</Code>.</p>
          </Step>
          <Step n={4} title="Copier l’identifiant d’application">
            <p>Sur la page de vue d’ensemble de l’application, copiez <strong>ID d’application (client)</strong>. Il sera la valeur de <Code>MICROSOFT_CLIENT_ID</Code>.</p>
          </Step>
          <Step n={5} title="Créer le secret client">
            <p>Allez dans <strong>Certificats et secrets → Nouveau secret client</strong>, choisissez une durée, puis <strong>copiez immédiatement la valeur</strong> (pas l’ID du secret). Elle n’est plus affichée ensuite. Elle sera la valeur de <Code>MICROSOFT_CLIENT_SECRET</Code>.</p>
            <p className="text-amber-800">Notez la date d’expiration : à l’échéance, les connexions échoueront jusqu’au renouvellement du secret.</p>
          </Step>
          <Step n={6} title="Ajouter les permissions de lecture">
            <p>Allez dans <strong>Autorisations d’API → Ajouter une autorisation → Microsoft Graph → Autorisations d’application</strong>, puis cochez :</p>
            <ul className="list-disc space-y-1 pl-5"><li><Code>User.Read.All</Code> : lire les utilisateurs (nom, adresse, état du compte).</li><li><Code>Organization.Read.All</Code> : lire le nom de l’annuaire.</li></ul>
            <p>Ne cochez rien d’autre : aucune lecture de messagerie, de fichiers ou de calendriers n’est nécessaire.</p>
          </Step>
          <Step n={7} title="Renseigner la configuration de l’API Humely">
            <p>Dans la configuration de l’API (fichier <Code>api/.env</Code>), renseignez :</p>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-[12px] leading-5 text-slate-100">{`MICROSOFT_CLIENT_ID=<ID d’application copié à l’étape 4>
MICROSOFT_CLIENT_SECRET=<valeur du secret copiée à l’étape 5>`}</pre>
            <p>Puis redémarrez l’API. Le bouton « Se connecter avec Microsoft 365 » devient alors actif.</p>
          </Step>
        </ol>
      </section>

      <section aria-labelledby="part-client" className="space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div>
          <h3 id="part-client" className="text-lg font-bold text-slate-900 dark:text-slate-100">Partie 2 · Connecter l’annuaire de votre organisation</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">À faire une fois, par un administrateur de votre organisation Humely, avec un compte administrateur Microsoft 365.</p>
        </div>
        <ol className="space-y-6">
          <Step n={1} title="Trouver l’identifiant de votre annuaire">
            <p>Dans le <strong>Microsoft Entra admin center</strong>, ouvrez <strong>Vue d’ensemble</strong> de votre organisation. Copiez <strong>ID de l’annuaire (tenant)</strong>. C’est un identifiant de la forme <Code>xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx</Code>.</p>
          </Step>
          <Step n={2} title="Ouvrir la fenêtre de connexion dans Humely">
            <p>Allez dans <strong>Paramètres → Organisation → Intégrations</strong>, puis cliquez sur <strong>Ajouter un annuaire</strong>, et restez sur l’onglet <strong>Microsoft Entra ID</strong>.</p>
          </Step>
          <Step n={3} title="Saisir l’identifiant et lancer la connexion">
            <p>Collez l’identifiant de l’annuaire dans le champ prévu, puis cliquez sur <strong>Se connecter avec Microsoft 365</strong>. Le bouton reste grisé tant que le format n’est pas correct.</p>
          </Step>
          <Step n={4} title="Accepter l’autorisation d’un administrateur">
            <p>Vous arrivez sur la page de connexion Microsoft. Connectez-vous avec un compte <strong>administrateur</strong> de votre organisation, puis acceptez les permissions demandées (lecture des utilisateurs et du nom de l’annuaire). Humely ne reçoit ni mot de passe ni message.</p>
          </Step>
          <Step n={5} title="Revenir dans Humely">
            <p>Vous êtes redirigé vers Humely avec la mention « Microsoft 365 est connecté ». Vous pouvez alors importer vos collaborateurs : bouton <strong>Importer depuis Microsoft 365</strong> sur la page des employés, ou <strong>Synchroniser</strong> dans la liste des annuaires.</p>
          </Step>
        </ol>
        <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"><ShieldCheck size={17} aria-hidden className="mt-0.5 shrink-0" /><p>Vous pouvez déconnecter l’annuaire à tout moment. Les collaborateurs déjà importés restent dans Humely. Pour le détail des données lues, voir la fenêtre de connexion.</p></div>
      </section>

      <section aria-labelledby="troubleshoot" className="space-y-3 rounded-2xl bg-slate-50 dark:bg-slate-800 p-6 text-sm text-slate-700 dark:text-slate-300">
        <h3 id="troubleshoot" className="font-bold text-slate-900 dark:text-slate-100">En cas de problème</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Le bouton reste grisé</strong> : la plateforme n’est pas encore configurée (partie 1), ou le format de l’identifiant est incorrect.</li>
          <li><strong>« Un administrateur doit autoriser »</strong> : la connexion a été faite avec un compte qui n’est pas administrateur, ou l’autorisation a été refusée. Recommencez avec un administrateur.</li>
          <li><strong>« Cet annuaire est déjà relié »</strong> : l’annuaire est déjà connecté à une autre organisation Humely.</li>
          <li><strong>« Le secret a expiré »</strong> (côté plateforme) : créez un nouveau secret client dans Entra et mettez à jour la configuration.</li>
        </ul>
      </section>
    </div>
  );
}
