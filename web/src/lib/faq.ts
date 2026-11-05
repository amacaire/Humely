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
        a: 'Non. Simulation et Sensibilisation sont inclus dans les deux offres et s’utilisent très bien indépendamment. Les fonctionnalités avancées de Risques Humains (vue d’ensemble, centre d’actions) sont réservées à l’offre Pro — voir le comparatif détaillé sur la page tarification.',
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
        a: 'Chaque offre a un prix par collaborateur et par mois, avec un minimum mensuel qui s’applique en dessous d’un certain effectif. Le calculateur de la page tarification applique exactement cette règle.',
      },
      {
        q: 'Quelle est la différence entre la facturation mensuelle et annuelle ?',
        a: 'Le tarif par collaborateur est identique. En facturation annuelle, 2 mois sont offerts : vous êtes facturé 10 fois le tarif mensuel en une fois, pour 12 mois de service.',
      },
      {
        q: 'Existe-t-il un engagement contractuel ?',
        a: 'Vous pouvez essayer Humely librement, sans carte bancaire. Aucune durée d’engagement n’est imposée par la plateforme ; les modalités commerciales définitives sont établies avec vous avant toute signature.',
      },
      {
        q: 'Peut-on changer de formule en cours de route ?',
        a: 'Oui. Vous pouvez passer d’Essentiel à Pro à tout moment, en nous le demandant.',
      },
      {
        q: 'Peut-on ajouter ou retirer des collaborateurs ?',
        a: 'Le prix suit votre effectif réel. Pour un montant exact après un changement d’effectif important, utilisez à nouveau le calculateur ou contactez l’équipe.',
      },
      {
        q: 'Comment obtenir un devis exact pour mon entreprise ?',
        a: 'Configurez votre effectif dans le calculateur de la page tarification : le montant affiché est le montant réel, pas une estimation vague. Pour toute question avant de vous engager, créer votre espace reste le moyen le plus rapide de joindre l’équipe.',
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
