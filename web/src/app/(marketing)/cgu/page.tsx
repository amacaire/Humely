import type { Metadata } from 'next';
import { LegalPage, Todo } from '../../../components/marketing/LegalPage';

export const metadata: Metadata = {
  title: 'Conditions générales d’utilisation et de vente · Humely',
  description: 'Les conditions qui encadrent l’utilisation de la plateforme Humely et la souscription à un abonnement payant.',
  alternates: { canonical: '/cgu' },
  robots: { index: true, follow: true },
};

export default function CguPage() {
  return (
    <LegalPage
      title="Conditions générales d’utilisation et de vente"
      intro="Les présentes conditions encadrent l’utilisation de la plateforme Humely par une organisation cliente (« le Client ») et la souscription à un abonnement payant. Elles s’appliquent entre professionnels : Humely est un service à destination des entreprises, pas des consommateurs particuliers."
      draft
    >
      <section>
        <h2>1. Objet</h2>
        <p>
          Humely est une plateforme de sensibilisation à la cybersécurité, composée de trois modules : simulation de campagnes de hameçonnage (phishing), formations interactives, et mesure du risque humain. Le Client y accède par un compte, et peut y donner accès à ses propres collaborateurs par des liens individuels, sans création de compte de leur côté.
        </p>
      </section>

      <section>
        <h2>2. Acceptation</h2>
        <p>
          La création d’un espace Humely vaut acceptation pleine et entière des présentes conditions. Si le Client ne les accepte pas, il doit s’abstenir de créer un compte ou de souscrire un abonnement.
        </p>
      </section>

      <section>
        <h2>3. Période d’essai</h2>
        <p>
          Chaque organisation bénéficie, à la création de son espace, d’une période d’essai de 14 jours pendant laquelle les trois modules sont utilisables sans moyen de paiement. À l’issue de cette période, l’accès aux modules nécessite un abonnement actif ; les données déjà saisies restent conservées, elles ne sont jamais supprimées du seul fait de la fin de la période d’essai.
        </p>
      </section>

      <section>
        <h2>4. Tarifs et facturation</h2>
        <p>
          Les tarifs en vigueur, exprimés hors taxes, sont publiés sur la page <a href="/tarification">tarification</a> et calculés par collaborateur avec un minimum mensuel par organisation. Le Client choisit une facturation mensuelle ou annuelle au moment de la souscription. Les prix peuvent évoluer ; toute évolution est annoncée avant son entrée en vigueur et ne s’applique pas rétroactivement à une période déjà facturée.
        </p>
      </section>

      <section>
        <h2>5. Paiement et reconduction</h2>
        <p>
          Le paiement est traité par Stripe ; Humely ne stocke jamais les coordonnées bancaires du Client. L’abonnement se renouvelle automatiquement à chaque échéance (mensuelle ou annuelle), sauf résiliation préalable dans les conditions de l’article 6. En cas d’échec de paiement, l’accès aux modules peut être suspendu dans les conditions de l’article 7.
        </p>
      </section>

      <section>
        <h2>6. Résiliation</h2>
        <p>
          Le Client peut résilier son abonnement à tout moment, de façon autonome, depuis le portail de facturation sécurisé accessible depuis son espace Humely. Les modalités exactes de résiliation (effet immédiat ou à la fin de la période déjà payée) sont celles affichées dans ce portail au moment de la demande. <Todo>Délai de préavis contractuel et conditions de remboursement d’une période déjà facturée : à arrêter commercialement avant publication.</Todo>
        </p>
      </section>

      <section>
        <h2>7. Suspension pour défaut de paiement ou fin de période d’essai</h2>
        <p>
          Si la période d’essai se termine sans abonnement actif, ou si un abonnement cesse d’être actif (échec de paiement, résiliation), l’accès aux trois modules est suspendu : les collaborateurs ne peuvent plus être inscrits à de nouvelles campagnes ou formations, et aucune nouvelle action n’est lancée. Cette suspension ne supprime aucune donnée déjà enregistrée ; elle est levée automatiquement dès qu’un abonnement actif est rétabli.
        </p>
      </section>

      <section>
        <h2>8. Obligations du Client</h2>
        <ul>
          <li>Informer ses collaborateurs, avant toute campagne de simulation, que l’organisation utilise un outil de sensibilisation au hameçonnage (voir la base légale décrite dans la <a href="/rgpd">politique RGPD</a>).</li>
          <li>Ne pas utiliser les résultats individuels d’un collaborateur (clic, score, progression) à des fins disciplinaires ou de sanction individuelle.</li>
          <li>S’assurer que les adresses e-mail et informations des collaborateurs qu’il importe dans la plateforme sont exactes et qu’il est habilité à les traiter.</li>
          <li>Maintenir la confidentialité des identifiants de connexion de ses propres utilisateurs (administrateurs, analystes).</li>
        </ul>
      </section>

      <section>
        <h2>9. Disponibilité et support</h2>
        <p>
          Humely s’efforce d’assurer une disponibilité continue de la plateforme, sans garantie contractuelle de disponibilité (SLA) à ce jour. Le Client peut contacter l’équipe Humely via le <a href="/contact">formulaire de contact</a>. <Todo>Un engagement de disponibilité chiffré et un temps de réponse support garanti restent à définir si le Client final l’exige contractuellement.</Todo>
        </p>
      </section>

      <section>
        <h2>10. Propriété intellectuelle</h2>
        <p>
          Les scénarios de simulation, modèles de formation et contenus fournis par Humely restent la propriété de Humely ou de ses propres concédants ; le Client bénéficie d’un droit d’usage pour la durée de son abonnement, non exclusif et non cessible. Les contenus propres au Client (sa marque, les formations qu’il crée lui-même) restent sa propriété.
        </p>
      </section>

      <section>
        <h2>11. Données personnelles</h2>
        <p>
          Le traitement des données personnelles, les rôles respectifs de Humely et du Client, et les droits des personnes concernées sont décrits dans la <a href="/rgpd">politique RGPD</a>, qui fait partie intégrante des présentes conditions.
        </p>
      </section>

      <section>
        <h2>12. Modification des conditions</h2>
        <p>
          Humely peut modifier les présentes conditions ; toute modification substantielle est annoncée au Client avant son entrée en vigueur. La poursuite de l’utilisation de la plateforme après cette annonce vaut acceptation de la nouvelle version.
        </p>
      </section>

      <section>
        <h2>13. Droit applicable et juridiction</h2>
        <p>Les présentes conditions sont soumises au droit français. Tout litige relève, à défaut d’accord amiable, de la compétence des tribunaux français.</p>
      </section>

      <section>
        <h2>14. Contact</h2>
        <p>
          Pour toute question sur ces conditions, le Client peut écrire via le <a href="/contact">formulaire de contact</a> ou à l’adresse indiquée dans les <a href="/mentions-legales">mentions légales</a>.
        </p>
      </section>
    </LegalPage>
  );
}
