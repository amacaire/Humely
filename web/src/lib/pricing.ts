// Public pricing, as the marketing site and the in-app plan picker use it. NOTHING is defined here any more: prices, tiers, floors, the annual rule and the
// marketing copy of each offer come from the commercial catalogue (./commercial/catalog.ts), and every amount is computed by the pricing engine
// (./commercial/pricing-engine.ts) — verbatim copies of the API's own files (see api/scripts/sync-commercial.mjs), so the amount displayed is, by
// construction, the amount Stripe Checkout is asked to charge. This file only adapts them to the euro-based shapes the pricing components already use.
//
// Prices stay PROVISIONAL until the founder validates a price book (ACTIVE_PRICE_BOOK in the catalogue): the mechanism is real, the euro amounts are not yet
// validated commercially. Entreprise is a self-serve plan like the other two (published price, up to its own ceiling); above that ceiling a plan has no online price.
import { ACTIVE_PRICE_BOOK, AI_MONTHLY_REQUESTS, PLAN_MARKETING, PLANNED_FEATURES, SELF_SERVE_PLAN_IDS, SENTINEL_AVAILABILITY, priceBook, selfServeCeiling, type BillingPeriod, type Feature, type ProductModule, type SelfServePlanId } from './commercial/catalog';
import { HARD_MAX_EMPLOYEES, clampEmployees as engineClamp, quote, type Quote } from './commercial/pricing-engine';

export type PlanId = SelfServePlanId;
export type { BillingPeriod, Quote };

const BOOK = priceBook(ACTIVE_PRICE_BOOK);

export type PricingPlan = {
  id: PlanId;
  name: string;
  /** One word for what the plan is for: Lancer, Piloter, Gouverner. */
  role: string;
  tagline: string;
  /** € HT per employee per month of the FIRST tier (the headline "from" rate). With graduated tiers the engine prices the rest. */
  perEmployee: number;
  /** € HT monthly floor, regardless of headcount. */
  minimum: number;
  /** The tiers of the active price book, in euros: [{ upTo, perEmployee }]. One entry = a flat price. */
  tiers: Array<{ upTo: number | null; perEmployee: number }>;
  /** The most collaborators this plan sells online; above it the plan is a quote. */
  maxSelfServe: number;
  highlight: boolean;
  includes: string[];
  cta: { label: string };
};

export const PRICING_PLANS: PricingPlan[] = SELF_SERVE_PLAN_IDS.map((id) => {
  const price = BOOK.plans[id];
  const marketing = PLAN_MARKETING[id];
  return {
    id,
    name: marketing.name,
    role: marketing.role,
    tagline: marketing.tagline,
    perEmployee: price.tiers[0].unitCents / 100,
    minimum: price.floorCents / 100,
    tiers: price.tiers.map((t) => ({ upTo: t.upTo, perEmployee: t.unitCents / 100 })),
    maxSelfServe: selfServeCeiling(BOOK, id),
    highlight: marketing.highlight,
    includes: marketing.includes,
    cta: { label: marketing.ctaLabel },
  };
});

/** Months NOT billed when paying annually — "2 mois offerts" means 10 months are billed for 12 months of service. */
export const ANNUAL_MONTHS_OFFERED = BOOK.annualMonthsOffered;
export const BILLED_MONTHS_ANNUAL = 12 - ANNUAL_MONTHS_OFFERED;

export const MIN_EMPLOYEES = BOOK.minEmployees;
/** The most people the self-serve price covers; above it the offer is a quote (Entreprise). */
export const MAX_EMPLOYEES = BOOK.maxSelfServeEmployees;
/** The slider's own travel stops short of MAX_EMPLOYEES — past this, only the numeric field can reach higher counts. */
export const SLIDER_MAX = 1_000;

export function clampEmployees(n: number): number {
  return Math.min(MAX_EMPLOYEES, engineClamp(n, BOOK));
}

export function planById(id: PlanId): PricingPlan {
  const plan = PRICING_PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Offre inconnue : ${id}`);
  return plan;
}

export type PriceEstimate = {
  planId: PlanId;
  employees: number;
  billing: BillingPeriod;
  /** The tier lines before the floor, in euros. */
  rawMonthly: number;
  /** max(floor, rawMonthly) — what is actually billed per month of service, whatever the billing period. */
  baseMonthly: number;
  minimumApplied: boolean;
  /** The headline "per month" figure: the monthly base, or the true monthly average of the annual charge, so the discount is visible in the number itself. */
  displayMonthly: number;
  /** What is charged per billing cycle (one month, or ten months at once). */
  chargePerCycle: number;
  /** Total paid over 12 months of service under the selected billing period. */
  annualTotal: number;
  /** What annual billing saves over a year at this headcount, whichever period is selected. */
  annualSavings: number;
  perEmployeePerMonth: number;
  /** One line per tier reached (a single line for a flat price): the breakdown a graduated grid needs to be explainable. */
  lines: Array<{ from: number; to: number; count: number; perEmployee: number; subtotal: number }>;
  /** True when the headcount is above THIS plan's self-serve ceiling: there is no online price, the offer is a quote. */
  quoteOnly: boolean;
  /** The most collaborators this plan sells online. */
  ceiling: number;
};

/** The one place every price shown on the site is computed: the calculator, the plan cards and the in-app plan picker all call this, which calls the engine Stripe's amount comes from. */
export function estimatePrice(planId: PlanId, employeesInput: number, billing: BillingPeriod): PriceEstimate {
  planById(planId);
  const q = quote({ plan: planId, employees: employeesInput, billing, bookVersion: BOOK.version });
  const eur = (cents: number) => cents / 100;
  return {
    planId,
    employees: q.employees,
    billing,
    rawMonthly: eur(q.rawMonthlyCents),
    baseMonthly: eur(q.baseMonthlyCents),
    minimumApplied: q.floorApplied,
    displayMonthly: eur(q.displayMonthlyCents),
    chargePerCycle: eur(q.chargeCents),
    annualTotal: eur(q.yearTotalCents),
    annualSavings: eur(q.annualSavingsCents),
    perEmployeePerMonth: eur(q.displayMonthlyCents) / q.employees,
    lines: q.lines.map((l) => ({ from: l.from, to: l.to, count: l.count, perEmployee: eur(l.unitCents), subtotal: eur(l.subtotalCents) })),
    quoteOnly: q.quoteOnly,
    ceiling: q.selfServeCeiling,
  };
}

export const MAX_SELF_SERVE = HARD_MAX_EMPLOYEES;

export type FeatureValue = boolean | string;
/**
 * `feature` / `module`: the catalogue entry this row describes. A row bound to one is checked against what each plan REALLY includes (lib/claims.test.ts), so the public
 * comparison can never say Essentiel has something it does not. A row with a text value ("Disponible à la commercialisation", a quota) is bound to nothing: it
 * promises no function that exists today.
 */
export type FeatureRow = { label: string; essentiel: FeatureValue; pro: FeatureValue; entreprise: FeatureValue; hint?: string; feature?: Feature; module?: ProductModule };
export type FeatureCategory = { id: string; label: string; rows: FeatureRow[] };

// Reorganized from the flat comparison list already on /tarification (same claims, same two tiers) into
// categories that mirror the three Humely products, so the comparison reinforces what each product
// page already explains rather than repeating it as an undifferentiated list. No feature here is new —
// every row existed in the previous flat table.
export const FEATURE_CATEGORIES: FeatureCategory[] = [
  {
    id: 'simulation',
    label: 'Humely Simulation',
    rows: [
      { label: 'Campagnes de phishing et bibliothèque de scénarios', essentiel: true, pro: true, entreprise: true },
      { label: 'Modèles d’e-mails et pages de destination, éditeur visuel', essentiel: true, pro: true, entreprise: true },
      { label: 'Rapport de campagne (entonnoir de clics, points d’attention)', essentiel: true, pro: true, entreprise: true },
      { label: 'Explication pédagogique juste après un clic', essentiel: true, pro: true, entreprise: true },
    ],
  },
  {
    id: 'sensibilisation',
    label: 'Humely Sensibilisation',
    rows: [
      { label: 'Bibliothèque de formations et quiz', essentiel: true, pro: true, entreprise: true },
      { label: 'Assignation manuelle des formations', essentiel: true, pro: true, entreprise: true },
      { label: 'Assignation automatique après un clic de simulation', essentiel: false, pro: true, entreprise: true, feature: 'programs.automation', hint: 'À partir de Pro, le module adapté est assigné sans action manuelle dès qu’une simulation révèle un besoin.' },
      { label: 'Relances, échéances et nouvel essai automatiques', essentiel: false, pro: true, entreprise: true, feature: 'programs.automation' },
      { label: 'Course Studio : créer vos propres cours', essentiel: false, pro: true, entreprise: true, feature: 'course.studio' },
      { label: 'Programmes de formation automatiques', essentiel: false, pro: true, entreprise: true, feature: 'programs.automation' },
    ],
  },
  {
    id: 'risques-humains',
    label: 'Humely Risque humain',
    rows: [
      { label: 'Score de risque humain global et sa tendance', essentiel: true, pro: true, entreprise: true, module: 'RISK' },
      { label: 'Les quatre comportements et les actions prioritaires', essentiel: false, pro: true, entreprise: true, feature: 'risk.detail', hint: 'À partir de l’offre Pro : la vue détaillée croise les résultats de Simulation et de Sensibilisation.' },
      { label: 'Accompagnement individuel et vue par groupe et par équipe', essentiel: false, pro: true, entreprise: true, feature: 'risk.detail' },
      { label: 'Rapport direction (PDF et CSV)', essentiel: false, pro: true, entreprise: true, feature: 'risk.detail' },
      { label: 'Fuites de données : surveillance de l’exposition des adresses', essentiel: false, pro: true, entreprise: true, feature: 'risk.detail' },
    ],
  },
  {
    id: 'experience',
    label: 'Expérience collaborateur',
    rows: [
      { label: 'Espace personnel pour chaque collaborateur, sans compte à créer', essentiel: true, pro: true, entreprise: true },
      { label: 'Gamification : XP, badges et défis', essentiel: true, pro: true, entreprise: true },
      { label: 'Cyber League : podium, classement et « Employé Cyber du Mois », sur adhésion volontaire', essentiel: false, pro: true, entreprise: true, feature: 'league' },
    ],
  },
  {
    id: 'pilotage',
    label: 'Pilotage de l’organisation',
    rows: [
      { label: 'Synchronisation d’annuaire Microsoft Entra ID', essentiel: false, pro: true, entreprise: true, feature: 'directory.sync', hint: 'L’import par fichier CSV est disponible dans toutes les offres.' },
      { label: 'Archives de rapports mensuels et trimestriels', essentiel: false, pro: true, entreprise: true, feature: 'reports.archive' },
      { label: 'Assistant IA', essentiel: `${AI_MONTHLY_REQUESTS.essentiel} requêtes par mois`, pro: `${AI_MONTHLY_REQUESTS.pro} requêtes par mois`, entreprise: `${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois`, feature: 'ai.assistant', hint: 'Au-delà, l’assistant se bloque jusqu’au mois suivant : il ne déclenche jamais de facturation.' },
    ],
  },
  {
    id: 'securite',
    label: 'Sécurité',
    rows: [
      { label: 'Password Health : solidité des mots de passe saisis en simulation', essentiel: false, pro: true, entreprise: true, feature: 'password.health', hint: 'Mesuré dans le navigateur : jamais le mot de passe lui-même, seulement un niveau.' },
      { label: 'Humely Sentinel : sécurité des comptes Microsoft 365 et Active Directory', essentiel: false, pro: SENTINEL_AVAILABILITY, entreprise: SENTINEL_AVAILABILITY },
      { label: 'Humely Vault : gestionnaire de mots de passe', essentiel: false, pro: PLANNED_FEATURES.vault.availability, entreprise: PLANNED_FEATURES.vault.availability },
    ],
  },
  {
    id: 'gouvernance',
    label: 'Gouvernance et conformité',
    rows: [
      { label: 'Rôles personnalisés et permissions fines pour votre équipe d’administration', essentiel: false, pro: false, entreprise: true, feature: 'roles.custom', hint: 'Les rôles standards sont disponibles dans toutes les offres.' },
      { label: 'Export du journal d’audit en CSV', essentiel: false, pro: false, entreprise: true, feature: 'audit.export', hint: 'Le journal lui-même (qui a fait quoi, quand) est consultable dans toutes les offres ; l’export est réservé à Entreprise.' },
      { label: 'Authentification unique (SSO)', essentiel: false, pro: false, entreprise: PLANNED_FEATURES.sso.availability },
    ],
  },
];
