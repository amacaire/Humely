import type { Metadata } from 'next';
import { LegalPage, Todo } from '../../../components/marketing/LegalPage';

export const metadata: Metadata = {
  title: 'Mentions légales · Humely',
  description: 'Informations légales sur l’éditeur du site Humely et sur son hébergement.',
  alternates: { canonical: '/mentions-legales' },
  robots: { index: true, follow: true },
};

export default function MentionsLegalesPage() {
  return (
    <LegalPage title="Mentions légales" intro="Informations sur l’éditeur du site, son hébergement et les droits qui s’y appliquent." draft>
      <section>
        <h2>Éditeur du site</h2>
        <ul>
          <li>Raison sociale : <Todo>à compléter</Todo></li>
          <li>Forme juridique et capital social : <Todo>à compléter</Todo></li>
          <li>Immatriculation (RCS, SIREN ou SIRET) : <Todo>à compléter</Todo></li>
          <li>Siège social : <Todo>adresse à compléter</Todo></li>
          <li>Numéro de TVA intracommunautaire : <Todo>à compléter si assujetti</Todo></li>
          <li>Contact : <Todo>adresse e-mail de contact</Todo></li>
        </ul>
      </section>

      <section>
        <h2>Directeur de la publication</h2>
        <p>
          <Todo>nom et fonction</Todo>
        </p>
      </section>

      <section>
        <h2>Hébergement</h2>
        <p>
          Le site et l’application sont hébergés par <Todo>nom, adresse et coordonnées de l’hébergeur</Todo>.
        </p>
      </section>

      <section>
        <h2>Propriété intellectuelle</h2>
        <p>
          L’ensemble des contenus de ce site (textes, images, logotype, symbole et mascotte) est la propriété de l’éditeur ou fait l’objet d’une autorisation d’utilisation. Toute reproduction, même partielle, sans autorisation écrite préalable est interdite.
        </p>
      </section>

      <section>
        <h2>Données personnelles</h2>
        <p>
          Le traitement des données personnelles est décrit dans la <a href="/rgpd">politique RGPD</a>.
        </p>
      </section>

      <section>
        <h2>Conditions d’utilisation et de vente</h2>
        <p>
          L’utilisation de la plateforme et la souscription à un abonnement payant sont régies par les <a href="/cgu">conditions générales d’utilisation et de vente</a>.
        </p>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>
          Ce site ne dépose aucun cookie, ni publicitaire ni de mesure d’audience. L’identifiant de session anonyme utilisé pour les statistiques de fréquentation du site est stocké uniquement dans le <em>sessionStorage</em> du navigateur, jamais dans un cookie ni dans un stockage persistant : il disparaît à la fermeture de l’onglet et ne permet jamais de relier deux visites entre elles. Voir le détail dans la <a href="/rgpd">politique RGPD</a>.
        </p>
      </section>

      <section>
        <h2>Responsabilité</h2>
        <p>
          Les informations de ce site sont données à titre indicatif et peuvent évoluer. L’éditeur s’efforce de les maintenir exactes, sans pouvoir garantir l’absence d’erreur ou d’indisponibilité.
        </p>
      </section>

      <section>
        <h2>Droit applicable</h2>
        <p>Le présent site est soumis au droit français. En cas de litige, les tribunaux français sont seuls compétents.</p>
      </section>
    </LegalPage>
  );
}
