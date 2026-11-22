// The public FAQ (/faq). Every answer here is grounded in something real and verifiable elsewhere in the
// product or this codebase — nothing here promises a certification, a hosting location, a support channel
// or a feature that doesn't actually exist. When a real prospect question has no honest answer yet (e.g.
// "where is my data hosted?", "how do I reach support?"), it is deliberately left out rather than guessed
// at — see the commit/PR history for the reasoning, not invented copy to fill a category.
//
// Supersedes the old FAQ_ENTRIES in pricing.ts (removed): that array only ever covered pricing, and had
// drifted from the rest of the site after the "sans engagement imposé" rewrite. This is the one source of
// truth for FAQ content now.

export type FaqEntry = { q: string; a: string };
export type FaqCategory = { id: string; label: string; entries: FaqEntry[] };

export const FAQ_CATEGORIES: FaqCategory[] = [
  {
    id: 'produit',
    label: 'Le produit',
    entries: [
      {
        q: 'Qu’est-ce que Humely, concrètement ?',
        a: 'Humely combine trois modules complémentaires : Simulation (de fausses attaques de phishing réalistes pour tester vos équipes), Sensibilisation (des formations courtes, assignées automatiquement selon les résultats réels) et Risques Humains (une vue d’ensemble du risque par thème, avec les actions prioritaires). Les trois fonctionnent ensemble : une simulation peut déclencher la bonne formation, et chaque formation alimente la mesure du risque.',
      },
      {
        q: 'Dois-je utiliser les trois modules ?',
        a: 'Non. Simulation, Sensibilisation et la maturité cyber humaine globale avec sa tendance sont inclus dans les deux offres et s’utilisent très bien indépendamment. Le détail de Risques Humains (quatre comportements, actions prioritaires, accompagnement individuel, groupes, rapport direction) est réservé à l’offre Pro — voir le comparatif détaillé sur la page tarification.',
      },
      {
        q: 'Mes collaborateurs doivent-ils créer un compte ?',
        a: 'Non. Chaque collaborateur accède à sa formation et à son espace personnel via un lien sécurisé envoyé par e-mail, sans compte ni mot de passe à retenir.',
      },
      {
        q: 'La Cyber League affiche-t-elle un classement nominatif de mes employés ?',
        a: 'La Cyber League (podium, classement et « Employé Cyber du Mois ») est incluse dans l’offre Pro ; XP, badges et défis le sont dans toutes les offres. Seuls les collaborateurs qui choisissent de participer y apparaissent, et chacun peut se retirer à tout moment. Ce que voient les collègues (pseudonyme, initiales ou prénom) est réglé par l’organisation. Les managers ne voient les noms que si l’organisation l’active explicitement, et chaque collaborateur en est alors informé sur sa page. Côté pilotage, le module Risques Humains ne montre jamais de palmarès individuel — les résultats sont agrégés par groupe, avec un seuil minimal avant affichage, pour qu’aucune personne ne puisse être identifiée isolément.',
      },
    ],
  },
  {
    id: 'tarification',
    label: 'Tarification & facturation',
    entries: [
      {
        q: 'Comment est calculé le prix ?',
        a: 'Chaque offre a un prix par collaborateur et par mois, avec un minimum mensuel qui s’applique en dessous d’un certain effectif. Le calculateur de la page tarification applique exactement la règle utilisée au moment du paiement : le montant affiché est le montant demandé, hors taxes.',
      },
      {
        q: 'Qu’est-ce qu’un collaborateur facturé ?',
        a: 'Une personne active dans Humely. Un collaborateur archivé, désactivé ou effacé n’est pas compté. Les membres de l’équipe d’administration ne sont pas comptés non plus, sauf s’ils sont aussi ajoutés comme collaborateurs. Les collaborateurs n’ont pas de compte à créer.',
      },
      {
        q: 'Quelle offre choisir ?',
        a: 'Essentiel suffit pour lancer des simulations et des formations en les assignant vous-même, et pour suivre votre score de risque humain. Pro ajoute ce qui évite le travail manuel et permet de piloter : programmes automatiques, détail du risque humain, Course Studio, synchronisation d’annuaire, archives de rapports et Cyber League. Entreprise ajoute ce qui sert à gouverner : rôles personnalisés pour votre équipe d’administration, export du journal d’audit, un volume d’assistant IA plus important, avec un prix affiché jusqu’à 2 000 collaborateurs.',
      },
      {
        q: 'Quelle est la différence entre la facturation mensuelle et annuelle ?',
        a: 'Le tarif par collaborateur est identique. En facturation annuelle, 2 mois sont offerts : vous êtes facturé 10 fois le tarif mensuel en une fois, pour 12 mois de service.',
      },
      {
        q: 'Comment fonctionne l’essai gratuit, et que se passe-t-il après ?',
        a: 'L’essai dure 14 jours, sans carte bancaire, avec toutes les fonctions ouvertes ; une campagne y compte au plus 50 destinataires. Aucun paiement n’est jamais déclenché automatiquement. À la fin de l’essai, sans abonnement, vos données restent consultables 30 jours (lecture et export) mais plus rien ne peut être créé ni envoyé ; rien n’est supprimé. Vous choisissez une offre pour continuer.',
      },
      {
        q: 'Existe-t-il un engagement contractuel ?',
        a: 'Aucune durée d’engagement n’est imposée en facturation mensuelle. Vous pouvez résilier depuis votre espace ; l’abonnement reste actif jusqu’à la fin de la période déjà payée.',
      },
      {
        q: 'Peut-on changer de formule en cours de route ?',
        a: 'Oui. Le propriétaire de l’organisation peut changer d’offre, d’effectif ou de périodicité depuis Paramètres > Abonnement. Le montant exact du changement est affiché avant de confirmer, et ce que vous gagnez ou perdez comme fonctions est indiqué. Une hausse (plus de collaborateurs, offre supérieure) s’applique tout de suite et se facture au prorata. Une baisse (moins de collaborateurs, offre inférieure, passage de l’annuel au mensuel) prend effet au renouvellement : vous gardez ce que vous avez payé jusque-là, et aucun avoir n’est émis pour la période en cours.',
      },
      {
        q: 'Que se passe-t-il si j’ajoute plus de collaborateurs que prévu ?',
        a: 'Votre abonnement couvre un effectif donné. Au-delà, l’ajout est refusé avec la marche à suivre : le propriétaire augmente l’effectif depuis Paramètres > Abonnement, après avoir vu l’effet sur le prix, ou vous archivez des collaborateurs qui ne sont plus actifs. Rien n’est facturé rétroactivement.',
      },
      {
        q: 'Que se passe-t-il si un paiement échoue ?',
        a: 'Vos responsables d’abonnement sont prévenus par e-mail, et votre accès reste ouvert 7 jours le temps de mettre à jour votre moyen de paiement. Passé ce délai sans paiement, vos données restent consultables 30 jours mais plus rien ne peut être créé ni envoyé ; rien n’est supprimé.',
      },
      {
        q: 'Existe-t-il un tarif pour les grandes organisations ?',
        a: 'Oui : l’offre Entreprise a un prix affiché, calculé comme celui des autres offres selon le nombre de collaborateurs, jusqu’à 2 000 collaborateurs. Au-delà, ou pour plusieurs organisations à gérer ou des conditions de contrat particulières, demandez un devis : l’équipe revient vers vous avec une proposition adaptée.',
      },
      {
        q: 'Que se passe-t-il quand je passe de Pro à Entreprise, ou l’inverse ?',
        a: 'Le passage à une offre supérieure est immédiat : les fonctions s’ouvrent tout de suite et seul le complément est facturé, au prorata de la période en cours, avec le montant exact montré avant de confirmer. Le passage à une offre inférieure prend effet au renouvellement : vous gardez ce que vous avez payé jusque-là, sans avoir ni remboursement. Un changement d’offre ne se combine pas avec une baisse d’effectif le même jour : changez d’abord d’offre, puis d’effectif.',
      },
      {
        q: 'Existe-t-il une offre pour les revendeurs et les prestataires ?',
        a: 'Oui : un compte revendeur gère plusieurs organisations clientes depuis un seul accès, avec marque du cabinet et rapport consolidé. Les conditions commerciales de revente (tarif de gros, remises de volume) sont précisées avec chaque partenaire : voyez la page revendeurs et cabinets.',
      },
    ],
  },
  {
    id: 'securite',
    label: 'Sécurité & confidentialité',
    entries: [
      {
        q: 'Comment mes données sont-elles isolées de celles des autres clients ?',
        a: 'Chaque organisation est cloisonnée : les données sont séparées par organisation, et chaque accès est vérifié côté serveur avant d’être autorisé.',
      },
      {
        q: 'Les simulations de phishing sont-elles légales ?',
        a: 'Oui : tous les scénarios sont pédagogiques, destinés à des tests contrôlés sur vos propres collaborateurs, dans le cadre que vous définissez vous-même.',
      },
      {
        q: 'Proposez-vous l’authentification à deux facteurs ?',
        a: 'Oui, par application d’authentification (TOTP), avec des codes de secours à conserver en cas de perte d’accès. Une organisation peut aussi l’imposer à l’ensemble de ses membres.',
      },
      {
        q: 'Que se passe-t-il quand un collaborateur quitte l’entreprise ?',
        a: 'Vous pouvez désactiver son accès, ou exporter puis effacer ses données personnelles directement depuis votre espace, conformément au RGPD.',
      },
      {
        q: 'Les actions administratives sont-elles tracées ?',
        a: 'Oui : les actions importantes (création, modification, suppression) sont journalisées pour la traçabilité et la conformité.',
      },
    ],
  },
  {
    id: 'mise-en-route',
    label: 'Mise en route',
    entries: [
      {
        q: 'Comment démarrer ?',
        a: 'Créez votre espace en quelques minutes, sans carte bancaire. Vous êtes ensuite guidé pour ajouter vos collaborateurs, configurer votre serveur d’envoi et activer la double authentification.',
      },
      {
        q: 'Dois-je configurer un serveur d’envoi (SMTP) ?',
        a: 'Oui, pour lancer une vraie campagne de simulation : Humely envoie depuis votre propre domaine, pour que les e-mails de test proviennent d’une adresse cohérente avec votre entreprise. Cette étape est guidée dès la création de votre espace.',
      },
      {
        q: 'Puis-je importer mes collaborateurs automatiquement ?',
        a: 'Oui, par import d’un fichier CSV ou par synchronisation avec votre annuaire Microsoft 365 (Entra ID).',
      },
      {
        q: 'Combien de temps avant de voir des résultats ?',
        a: 'Une campagne de simulation peut être envoyée le jour même, une fois votre serveur d’envoi configuré. Un premier rapport est disponible dès que les premiers collaborateurs ont interagi avec le test.',
      },
    ],
  },
  {
    id: 'pour-qui',
    label: 'Pour qui ?',
    entries: [
      {
        q: 'Humely est-il adapté à une petite entreprise ?',
        a: 'C’est notre cœur de cible : les offres sont pensées pour une PME sans équipe cybersécurité dédiée, avec un prix qui suit votre effectif réel plutôt qu’un forfait pensé pour une grande structure.',
      },
      {
        q: 'Gérez-vous plusieurs organisations depuis un seul accès (cabinets, courtiers) ?',
        a: 'Oui : votre compte peut appartenir à plusieurs organisations clientes, chacune restant un espace Humely complet et isolé. L’accès multi-organisations est activé par l’équipe Humely pour chaque cabinet — voir la page dédiée aux cabinets et consultants.',
      },
    ],
  },
];
