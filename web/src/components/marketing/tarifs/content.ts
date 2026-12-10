import { AI_MONTHLY_REQUESTS, AVAILABILITY, COMMERCIAL_RULES, PLANNED_FEATURES, SENTINEL_AVAILABILITY } from '../../../lib/commercial/catalog';
import { ANNUAL_MONTHS_OFFERED, BILLED_MONTHS_ANNUAL, PRICING_PLANS, type PlanId } from '../../../lib/pricing';

/**
 * Copy of the pricing page. Every price, minimum, ceiling and availability wording is read from lib/pricing.ts and the
 * commercial catalog (the engine Stripe charges from): nothing here restates a number by hand.
 */

const plan = (id: PlanId) => PRICING_PLANS.find((p) => p.id === id)!;
const eur = (n: number) => `${n.toLocaleString('fr-FR')} €`;
/** First headcount at which per-collaborator pricing reaches the monthly minimum: below it, the minimum is billed. */
export const minimumUntil = (id: PlanId) => Math.ceil(plan(id).minimum / plan(id).perEmployee) - 1;
export const ENTERPRISE_CEILING = plan('entreprise').maxSelfServe;
export const SELF_SERVE_MAX = plan('essentiel').maxSelfServe;
const TRIAL_DAYS = COMMERCIAL_RULES.trialDays;

export const SECTIONS = [
  { id: 'offres', label: 'Offres et calcul' },
  { id: 'evolution', label: 'Ce qui change' },
  { id: 'plateforme', label: 'La plateforme' },
  { id: 'marche', label: 'Comparatif du marché' },
  { id: 'profils', label: 'Pour qui' },
  { id: 'partenaires', label: 'Partenaires' },
  { id: 'faq', label: 'Questions' },
];

export const REASSURANCE = [
  `${TRIAL_DAYS} jours d’essai, toutes les fonctions ouvertes`,
  'Aucune carte bancaire à l’inscription',
  'Prix hors taxes',
  'Facturation mensuelle ou annuelle',
  `${ANNUAL_MONTHS_OFFERED} mois offerts à l’année`,
];

/** The hero's staircase: one step per offer, its rate and what the level is for. */
export const STEPS = (['essentiel', 'pro', 'entreprise'] as const).map((id) => ({
  id,
  name: plan(id).name,
  verb: plan(id).role,
  rate: plan(id).perEmployee,
  minimum: plan(id).minimum,
}));

export type Offer = {
  id: PlanId;
  positioning: string;
  /** "Tout ce qui est inclus dans X" line, absent for the first offer. */
  inherits?: string;
  /** What makes the offer worth choosing: shown first, in full weight. */
  lead: string[];
  /** The rest of what it adds. */
  rest: string[];
  /** One line under the list: what is announced, never presented as available. */
  note?: string;
};

export const OFFERS: Offer[] = [
  {
    id: 'essentiel',
    positioning: 'Pour lancer une sensibilisation sérieuse sans y consacrer trop de temps.',
    lead: ['Campagnes de phishing et scénarios prêts à l’emploi', 'Bibliothèque de formations et quiz'],
    rest: [
      'Modèles d’e-mails et pages de destination',
      'Assignation manuelle des formations',
      'Espace personnel pour chaque collaborateur, sans compte à créer',
      'Score de risque humain global et sa tendance',
    ],
  },
  {
    id: 'pro',
    positioning: 'Pour automatiser la sensibilisation et piloter le risque humain dans la durée.',
    inherits: 'Tout Essentiel, et :',
    lead: ['Programmes automatiques', 'Formation assignée après chaque clic', 'Humely Risque humain détaillé'],
    rest: [
      'Relances, échéances et nouveaux essais automatiques',
      'Actions prioritaires',
      'Accompagnement individuel',
      'Rapport direction',
      'Cyber League sur adhésion volontaire',
    ],
    note: `Humely Sentinel inclus : ${SENTINEL_AVAILABILITY.toLowerCase()}.`,
  },
  {
    id: 'entreprise',
    positioning: 'Pour les organisations qui doivent encadrer les accès, rendre des comptes et former à grande échelle.',
    inherits: 'Tout Pro, et :',
    lead: ['Rôles personnalisés et permissions fines', 'Export du journal d’audit en CSV'],
    rest: [`Assistant IA : ${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois`],
    note: `Authentification unique (SSO) : ${PLANNED_FEATURES.sso.availability.toLowerCase()}. Prix affiché jusqu’à ${ENTERPRISE_CEILING.toLocaleString('fr-FR')} collaborateurs, sur devis au-delà.`,
  },
];

/** "What do I gain by moving up?" — the real differences, with their price step. */
export const UPGRADES = [
  {
    from: 'essentiel' as PlanId,
    to: 'pro' as PlanId,
    headline: 'La sensibilisation tourne sans vous, et vous savez où agir.',
    gains: [
      { title: 'Programmes automatiques', text: 'Un cycle qui se répète : simulation, formation, relance, nouvel essai.' },
      { title: 'Formation déclenchée après un clic', text: 'Le module adapté est assigné sans intervention manuelle.' },
      { title: 'Relances et nouveaux essais', text: 'Échéances suivies, retardataires relancés, apprentissage vérifié.' },
      { title: 'Risque humain détaillé', text: 'Les quatre comportements, leur évolution, la vue par groupe.' },
      { title: 'Actions prioritaires', text: 'Quoi faire en premier, chaque action avec sa raison.' },
      { title: 'Accompagnement individuel', text: 'Réservé aux personnes habilitées, pour suivre qui en a besoin.' },
      { title: 'Rapport direction', text: 'Une synthèse en PDF et CSV pour rendre compte.' },
      { title: 'Cyber League', text: 'Classement mensuel, uniquement pour qui choisit d’y participer.' },
    ],
  },
  {
    from: 'pro' as PlanId,
    to: 'entreprise' as PlanId,
    headline: 'Les accès sont encadrés, et chaque action laisse une trace exportable.',
    gains: [
      { title: 'Rôles personnalisés', text: 'Des rôles taillés pour votre équipe d’administration.' },
      { title: 'Permissions fines', text: 'Des droits ajustés au plus juste pour chaque rôle.' },
      { title: 'Export du journal d’audit', text: 'Le journal est consultable dans toutes les offres ; Entreprise l’exporte en CSV.' },
      { title: `Assistant IA : ${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois`, text: `Contre ${AI_MONTHLY_REQUESTS.pro} en Pro et ${AI_MONTHLY_REQUESTS.essentiel} en Essentiel. Au-delà, il se bloque jusqu’au mois suivant.` },
      { title: 'Authentification unique (SSO)', text: `${PLANNED_FEATURES.sso.availability} : annoncée, pas encore disponible.`, soon: true },
    ],
  },
];

/** The four products, and where each one is included: never "everything everywhere". */
export const BRICKS = [
  { verb: 'Repérer', name: 'Simulation', href: '/produits/simulation', dot: 'bg-rose-500', text: 'Des campagnes de phishing réalistes pour observer les réflexes, et une explication juste après un clic.', where: 'Toutes les offres' },
  { verb: 'Renforcer', name: 'Sensibilisation', href: '/produits/sensibilisation', dot: 'bg-sky-500', text: 'Des formations courtes, des quiz et des certificats, assignés au bon moment.', where: 'Toutes les offres · création de cours dès Pro' },
  { verb: 'Piloter', name: 'Risque humain', href: '/produits/risques-humains', dot: 'bg-amber-500', text: 'Des comportements observés transformés en indicateurs, en tendance et en actions prioritaires.', where: 'Score global dans toutes les offres · détail dès Pro' },
  { verb: 'Vérifier', name: 'Sentinel', href: '/produits/sentinel', dot: 'bg-cyan-500', text: 'Des contrôles en lecture seule des comptes Microsoft 365 et Active Directory, avec preuves et recommandations.', where: `Pro et Entreprise · ${SENTINEL_AVAILABILITY.toLowerCase()}` },
];

/** Profiles to recognise oneself in. The orientation follows the needs, never the headcount. */
export const PROFILES = [
  {
    title: 'Vous démarrez',
    who: 'Une organisation qui veut lancer la sensibilisation avec peu de temps à y consacrer.',
    needs: ['Démarrer rapidement', 'Sensibiliser les collaborateurs', 'Lancer des simulations', 'Garder une gestion simple'],
    plan: 'essentiel' as PlanId,
  },
  {
    title: 'Vous voulez que ça tourne',
    who: 'Une organisation qui veut automatiser et mesurer les progrès dans la durée.',
    needs: ['Automatiser les programmes', 'Former après chaque comportement à risque', 'Mesurer les progrès', 'Savoir où agir en priorité'],
    plan: 'pro' as PlanId,
  },
  {
    title: 'Vous devez rendre des comptes',
    who: 'Une organisation qui doit encadrer les accès de son équipe et tracer ce qui est fait.',
    needs: ['Encadrer les permissions', 'Exporter le journal d’audit', 'Structurer les accès', 'Former à grande échelle'],
    plan: 'entreprise' as PlanId,
  },
];

export const PARTNER_POINTS = [
  { title: 'Une organisation par client', text: 'Chaque client a son espace Humely complet, géré depuis un seul accès.' },
  { title: 'Des données isolées', text: 'Les espaces clients restent totalement isolés les uns des autres.' },
  { title: 'Votre nom et votre logo', text: 'Sur les pages des collaborateurs et les PDF de vos clients.' },
  { title: 'Des rapports consolidés', text: 'Un rapport CSV ou PDF reprend le dernier instantané de chaque client.' },
  { title: 'Avec l’équipe Humely', text: 'L’accès multi-organisations est activé cabinet par cabinet, avec vous.' },
];

const [ess, pro, ent] = (['essentiel', 'pro', 'entreprise'] as const).map(plan);

export const FAQ = [
  {
    q: 'Comment sont calculés les prix ?',
    a: `Chaque offre a un prix par collaborateur et par mois, hors taxes : ${eur(ess.perEmployee)} pour Essentiel, ${eur(pro.perEmployee)} pour Pro, ${eur(ent.perEmployee)} pour Entreprise. Le montant mensuel est le plus élevé des deux : ce prix multiplié par le nombre de collaborateurs, ou le minimum mensuel de l’offre. Le calculateur applique exactement la règle utilisée au moment du paiement.`,
  },
  {
    q: 'Quel est le minimum de facturation ?',
    a: `${eur(ess.minimum)} HT par mois pour Essentiel, ${eur(pro.minimum)} pour Pro, ${eur(ent.minimum)} pour Entreprise. Il s’applique tant que le calcul par collaborateur reste en dessous : jusqu’à ${minimumUntil('essentiel')} collaborateurs en Essentiel, ${minimumUntil('pro')} en Pro et ${minimumUntil('entreprise')} en Entreprise.`,
  },
  {
    q: 'Qu’est-ce qu’un collaborateur facturé ?',
    a: 'Une personne active dans Humely. Un collaborateur archivé, désactivé ou effacé n’est pas compté. Les membres de l’équipe d’administration ne sont pas comptés non plus, sauf s’ils sont aussi ajoutés comme collaborateurs.',
  },
  {
    q: 'Quelle est la différence entre la facturation mensuelle et annuelle ?',
    a: `Le prix par collaborateur est le même. En mensuel, vous payez chaque mois, sans durée d’engagement. En annuel, vous payez une fois ${BILLED_MONTHS_ANNUAL} fois le montant mensuel, pour 12 mois de service.`,
  },
  {
    q: `Que signifie « ${ANNUAL_MONTHS_OFFERED} mois offerts » ?`,
    a: `Qu’à l’année, ${BILLED_MONTHS_ANNUAL} mois sont facturés pour 12 mois d’utilisation. Exemple : Pro pour 100 collaborateurs coûte ${eur(pro.perEmployee * 100)} HT par mois, soit ${eur(pro.perEmployee * 100 * BILLED_MONTHS_ANNUAL)} HT à l’année au lieu de ${eur(pro.perEmployee * 100 * 12)}. Il n’existe pas d’autre remise.`,
  },
  { q: 'Les tarifs sont-ils HT ou TTC ?', a: 'Tous les prix affichés sont hors taxes. La TVA applicable s’ajoute sur la facture.' },
  {
    q: `L’essai de ${TRIAL_DAYS} jours nécessite-t-il une carte bancaire ?`,
    a: `Non. L’essai dure ${TRIAL_DAYS} jours, sans carte bancaire, avec toutes les fonctions ouvertes ; une campagne y compte au plus ${COMMERCIAL_RULES.trialMaxRecipientsPerCampaign} destinataires. Aucun paiement n’est déclenché automatiquement. Sans abonnement à la fin de l’essai, vos données restent consultables ${COMMERCIAL_RULES.readOnlyDaysAfterTrial} jours ; rien n’est supprimé.`,
  },
  {
    q: 'Peut-on changer d’offre ?',
    a: 'Oui, depuis Paramètres > Abonnement, avec le montant exact affiché avant de confirmer. Une hausse (offre supérieure, plus de collaborateurs) s’applique tout de suite et se facture au prorata. Une baisse prend effet au renouvellement, sans avoir pour la période en cours.',
  },
  {
    q: 'Peut-on ajouter des collaborateurs ?',
    a: 'Oui. Votre abonnement couvre un effectif : au-delà, le propriétaire de l’organisation l’augmente depuis Paramètres > Abonnement, après avoir vu l’effet sur le prix. Rien n’est facturé rétroactivement.',
  },
  {
    q: `Que se passe-t-il au-delà de ${ENTERPRISE_CEILING.toLocaleString('fr-FR')} collaborateurs ?`,
    a: `L’offre Entreprise a un prix affiché jusqu’à ${ENTERPRISE_CEILING.toLocaleString('fr-FR')} collaborateurs ; au-delà, elle est établie sur devis. Essentiel et Pro gardent leur prix affiché jusqu’à ${SELF_SERVE_MAX.toLocaleString('fr-FR')} collaborateurs. Vous pouvez toujours demander un devis.`,
  },
  {
    q: 'Toutes les fonctionnalités sont-elles incluses dans Essentiel ?',
    a: 'Non. Essentiel comprend la simulation, la bibliothèque de formations et le score de risque humain global. Les programmes automatiques, le détail du risque humain, la création de cours, la synchronisation d’annuaire et la Cyber League commencent avec Pro. Les rôles personnalisés et l’export du journal d’audit sont réservés à Entreprise.',
  },
  {
    q: 'Comment fonctionne l’offre Entreprise ?',
    a: `Comme les autres : un prix par collaborateur (${eur(ent.perEmployee)} HT par mois, minimum ${eur(ent.minimum)}), un essai de ${TRIAL_DAYS} jours et une souscription en ligne jusqu’à ${ENTERPRISE_CEILING.toLocaleString('fr-FR')} collaborateurs. Elle ajoute à Pro les rôles personnalisés, les permissions fines, l’export du journal d’audit et un assistant IA à ${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois.`,
  },
  {
    q: 'Le SSO est-il déjà disponible ?',
    a: `Pas encore. L’authentification unique est prévue dans l’offre Entreprise et porte la mention « ${AVAILABILITY.soon} » tant qu’elle n’est pas livrée.`,
  },
  {
    q: 'Peut-on obtenir un devis personnalisé ?',
    a: 'Oui : au-delà du prix affiché, pour plusieurs organisations à gérer ou des conditions de contrat particulières, demandez un devis. L’équipe revient vers vous avec une proposition.',
  },
  {
    q: 'Existe-t-il une offre partenaires ?',
    a: 'Oui, pour les cabinets, revendeurs et prestataires : une organisation par client, un seul accès, la marque du cabinet et un rapport consolidé. L’accès est activé cabinet par cabinet avec l’équipe Humely, et les conditions de revente sont précisées avec chaque partenaire.',
  },
  {
    q: 'Existe-t-il un engagement, et que se passe-t-il si un paiement échoue ?',
    a: `Aucune durée d’engagement en mensuel : vous résiliez depuis votre espace, l’abonnement reste actif jusqu’à la fin de la période payée. Si un paiement échoue, l’accès reste ouvert ${COMMERCIAL_RULES.paymentGraceDays} jours le temps de mettre à jour le moyen de paiement ; ensuite, les données restent consultables, rien n’est supprimé.`,
  },
];
