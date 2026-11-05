import type { Metadata } from 'next';
import { LegalPage, Todo } from '../../../components/marketing/LegalPage';

export const metadata: Metadata = {
  title: 'Politique RGPD · Humely',
  description: 'Comment Humely traite les données personnelles, pour le site et pour les collaborateurs de ses clients.',
  alternates: { canonical: '/rgpd' },
  robots: { index: true, follow: true },
};

export default function RgpdPage() {
  return (
    <LegalPage
      title="Politique RGPD"
      intro="Humely traite des données personnelles de deux façons : celles des visiteurs de ce site, et celles des collaborateurs des organisations qui utilisent la plateforme. Cette page explique les deux."
      draft
    >
      <section>
        <h2>1. Deux situations, deux rôles</h2>
        <p>
          <strong>Visiteurs du site.</strong> Pour les personnes qui consultent ce site ou demandent un pilote, l’éditeur (<Todo>raison sociale</Todo>) est responsable du traitement.
        </p>
        <p>
          <strong>Collaborateurs de nos clients.</strong> Pour les données des salariés saisies dans la plateforme, l’organisation cliente est responsable du traitement et Humely agit en qualité de sous-traitant, dans le cadre d’un contrat de traitement de données (DPA) <Todo>modèle à valider</Todo>.
        </p>
      </section>

      <section>
        <h2>2. Données traitées sur ce site</h2>
        <ul>
          <li>Les données que vous saisissez dans le formulaire d’inscription ou de demande de pilote : nom, e-mail, organisation.</li>
          <li>Les données techniques nécessaires au fonctionnement et à la sécurité du site.</li>
        </ul>
        <p>
          Ce site n’utilise aucun outil publicitaire ni aucun outil d’audience tiers (pas de Google Analytics, pas de pixel publicitaire). La seule mesure d’audience est first-party : un identifiant de session anonyme, généré dans le navigateur et stocké uniquement en <em>sessionStorage</em> (jamais dans un cookie, jamais dans un stockage persistant), permet de compter les pages vues et les parcours sans jamais relier deux visites entre elles ni collecter d’adresse IP. Ces événements sont conservés 13 mois puis supprimés automatiquement.
        </p>
      </section>

      <section>
        <h2>3. Données des collaborateurs, sur la plateforme</h2>
        <p>Selon les fonctions utilisées par l’organisation cliente, la plateforme peut traiter :</p>
        <ul>
          <li>l’identité professionnelle : nom, prénom, adresse e-mail, groupe ou équipe ;</li>
          <li>les résultats des exercices de sensibilisation et des formations : clics, réponses aux quiz, scores, dates ;</li>
          <li>la progression : points d’expérience, badges, niveau ;</li>
          <li>les préférences choisies par le collaborateur : photo de profil facultative, rappels par e-mail, participation volontaire à la Cyber League.</li>
        </ul>
        <p>
          Le collaborateur accède à son espace personnel par un lien individuel. Ce lien n’est jamais conservé en clair : il est stocké sous forme hachée, et il peut être renouvelé à tout moment.
        </p>
      </section>

      <section>
        <h2>4. Finalités</h2>
        <ul>
          <li>Sensibiliser aux risques de hameçonnage et suivre l’acquisition des bons réflexes.</li>
          <li>Assigner, rappeler et suivre les formations.</li>
          <li>Afficher, si le collaborateur l’a choisi, sa progression dans la Cyber League.</li>
          <li>Assurer la sécurité et l’intégrité de la plateforme.</li>
        </ul>
        <p>Le suivi n’a pas de finalité disciplinaire : les résultats servent à progresser, et les classements ne s’affichent qu’à la participation volontaire.</p>
      </section>

      <section>
        <h2>5. Base légale</h2>
        <p>
          Humely retient l’intérêt légitime de l’organisation cliente à sécuriser son système d’information et à former ses salariés aux risques de hameçonnage, à condition que ceux-ci en soient informés au préalable — c’est la base généralement retenue pour ce type d’outil de sensibilisation. L’organisation cliente reste responsable du traitement et doit confirmer que cette base légale correspond à sa propre situation avec son délégué à la protection des données ou son conseil juridique avant de déployer la plateforme auprès de ses salariés.
        </p>
      </section>

      <section>
        <h2>6. Durées de conservation</h2>
        <ul>
          <li>Les événements de mesure d’audience du site (section 2) sont conservés 13 mois, puis supprimés automatiquement.</li>
          <li>Les données d’un collaborateur (identité, résultats, progression) sont conservées pendant toute la durée du contrat entre Humely et l’organisation cliente.</li>
          <li>Un administrateur de l’organisation cliente peut, à tout moment, exporter ou effacer les données d’un collaborateur individuel depuis les réglages de son organisation.</li>
        </ul>
        <p>
          <Todo>Une suppression ou une restitution en libre-service de l’ensemble des données d’une organisation, à la fin du contrat, n’existe pas encore : cette opération se fait aujourd’hui manuellement, sur demande, auprès de l’équipe Humely — un délai de traitement engagé reste à fixer.</Todo>
        </p>
      </section>

      <section>
        <h2>7. Destinataires et sous-traitants</h2>
        <p>Selon les fonctions réellement activées par l’organisation cliente, les catégories de sous-traitants suivantes peuvent intervenir :</p>
        <ul>
          <li><strong>Hébergement</strong> de l’application et de la base de données : <Todo>nom, adresse et localisation de l’hébergeur, à compléter une fois l’infrastructure de production choisie</Todo>.</li>
          <li><strong>Envoi des e-mails</strong> (invitations, rappels, campagnes de simulation) : le service choisi et configuré par l’organisation cliente elle-même, ou, à défaut, celui configuré par Humely — <Todo>nom et localisation à compléter une fois ce service choisi pour la production</Todo>.</li>
          <li><strong>Paiement</strong>, uniquement pour une organisation qui souscrit un abonnement payant : Stripe, qui agit comme sous-traitant pour le traitement de la carte bancaire et des données de facturation.</li>
          <li><strong>Assistant Humely</strong>, uniquement si l’organisation utilise cette fonctionnalité : les messages échangés sont transmis à OpenRouter, qui les relaie vers un modèle d’intelligence artificielle tiers.</li>
          <li><strong>Connexion Microsoft 365</strong>, uniquement si l’organisation active cette intégration pour importer ses collaborateurs : Microsoft, via Entra ID.</li>
        </ul>
      </section>

      <section>
        <h2>8. Sécurité</h2>
        <ul>
          <li>Chaque organisation est isolée : ses données ne sont accessibles qu’à ses propres utilisateurs.</li>
          <li>Chaque accès est contrôlé côté serveur.</li>
          <li>Les liens personnels sont hachés et les actions importantes sont journalisées.</li>
        </ul>
      </section>

      <section>
        <h2>9. Vos droits</h2>
        <p>
          Vous disposez d’un droit d’accès, de rectification, d’effacement, de limitation et d’opposition, ainsi que d’un droit à la portabilité. Pour les données d’un collaborateur, la demande se fait auprès de son employeur, qui est responsable du traitement. Pour les données du site, écrivez à <Todo>adresse e-mail du DPO ou du contact</Todo>.
        </p>
        <p>Vous pouvez aussi introduire une réclamation auprès de la CNIL (cnil.fr).</p>
      </section>

      <section>
        <h2>10. Contact</h2>
        <p>
          Délégué à la protection des données : <Todo>à désigner ou à compléter</Todo>.
        </p>
      </section>
    </LegalPage>
  );
}
