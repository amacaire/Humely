// Single source of truth for Humely's public pricing — every price shown on /tarification (the plan cards,
// the calculator, the comparison table) and every calculation performed there reads from this file.
// A real Stripe Checkout/Portal/webhook integration exists (api/src/billing/*) — these figures ARE what
// Checkout actually charges (via api/src/billing/pricing.ts, the hand-kept server mirror of this file),
// not a number waiting on a future billing system. They remain explicitly marked here as provisional,
// pending commercial sign-off, which is a different thing: the mechanism is real, the exact euro amounts
// are not yet validated by whoever owns pricing.
// They were already live on /tarification before this file existed; this only centralizes them and
// fixes how the annual discount is computed (see below).

export type PlanId = 'essentiel' | 'pro' | 'academie';
export type BillingPeriod = 'monthly' | 'annual';

export type PricingPlan = {
  id: PlanId;
  name: string;
  tagline: string;
  /** € HT per employee per month, before the monthly minimum is applied. */
  perEmployee: number;
  /** € HT monthly minimum, regardless of headcount. */
  minimum: number;
  highlight: boolean;
  includes: string[];
  cta: { label: string };
};

// PROVISOIRE — montants déjà publiés sur /tarification avant cette refonte, jamais validés commercialement
// (voir le commentaire d'origine : "à valider avant mise en ligne"). Modifier uniquement ici.
export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'essentiel',
    name: 'Essentiel',
    tagline: 'Pour lancer une sensibilisation sérieuse sans y consacrer de temps.',
    perEmployee: 2,
    minimum: 39,
    highlight: false,
    includes: [
      'Campagnes de phishing et scénarios prêts à l’emploi',
      'Modèles d’e-mails et pages de destination',
      'Bibliothèque de formations et quiz',
      'Assignation manuelle des formations',
      'Espace personnel pour chaque collaborateur, sans compte à créer',
      'Gamification : XP, badges et défis',
      'Rapports de campagne et de formation',
      'Vérification gratuite des fuites de mots de passe',
    ],
    cta: { label: 'Démarrer avec Essentiel' },
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Pour automatiser la formation et piloter le risque humain dans la durée.',
    perEmployee: 4,
    minimum: 79,
    highlight: true,
    includes: [
      'Tout ce qui est inclus dans Essentiel',
      'Programmes automatiques : formation assignée après chaque clic',
      'Relances, échéances et nouvel essai automatiques',
      'Humely Risques Humains : compétences par thème et actions prioritaires',
      'Cyber League : podium, classement et « Employé Cyber du Mois », sur adhésion volontaire',
      'Vue par groupe et par équipe',
      'Rapports de progression sur la durée',
    ],
    cta: { label: 'Démarrer avec Pro' },
  },
  {
    id: 'academie',
    name: 'Académie',
    tagline: 'Pour qui veut uniquement la formation Humely, sans le simulateur de phishing ni le Risque humain.',
    perEmployee: 1,
    minimum: 19,
    highlight: false,
    includes: [
      'Bibliothèque de formations et quiz',
      'Assignation manuelle des formations',
      'Espace personnel pour chaque collaborateur, sans compte à créer',
      'Gamification : XP, badges et défis',
      'Rapports de formation',
      'Vérification gratuite des fuites de mots de passe',
    ],
    cta: { label: 'Démarrer avec Académie' },
  },
];

/** Months NOT billed when paying annually — "2 mois offerts" means 10 months are billed for 12 months of service. */
export const ANNUAL_MONTHS_OFFERED = 2;
export const BILLED_MONTHS_ANNUAL = 12 - ANNUAL_MONTHS_OFFERED;

export const MIN_EMPLOYEES = 1;
export const MAX_EMPLOYEES = 10_000;
/** The slider's own travel stops short of MAX_EMPLOYEES — past this, only the numeric field can reach higher counts (see SLIDER_MAX below). */
export const SLIDER_MAX = 1_000;

export function clampEmployees(n: number): number {
  if (!Number.isFinite(n)) return MIN_EMPLOYEES;
  return Math.min(MAX_EMPLOYEES, Math.max(MIN_EMPLOYEES, Math.round(n)));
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
  /** employees × perEmployee, before the monthly minimum. */
  rawMonthly: number;
  /** max(minimum, rawMonthly) — what's actually billed per month of service, regardless of billing period. */
  baseMonthly: number;
  minimumApplied: boolean;
  /** The headline "per month" figure for the selected billing period — equal to baseMonthly when
   * monthly, or the true monthly average (annual charge ÷ 12) when annual, so the discount is visible
   * in the number itself rather than only in a caption underneath it. */
  displayMonthly: number;
  /** What's actually charged per billing cycle: baseMonthly for monthly billing, or baseMonthly × BILLED_MONTHS_ANNUAL for annual. */
  chargePerCycle: number;
  /** Total paid over 12 months of service under the selected billing period. */
  annualTotal: number;
  /** What switching to annual billing would save over a year, at this headcount — computed
   * regardless of which `billing` is currently selected (always baseMonthly × ANNUAL_MONTHS_OFFERED),
   * so the incentive is visible even while looking at the monthly price, not just after switching. */
  annualSavings: number;
  perEmployeePerMonth: number;
};

/** The one place every price shown on /tarification is computed — the plan cards, the calculator's result
 * panel and (if it ever needs its own number) the comparison table all call this, so a change to the
 * billing rules only has to happen once. Pure function: no I/O, trivially unit-tested. */
export function estimatePrice(planId: PlanId, employeesInput: number, billing: BillingPeriod): PriceEstimate {
  const plan = planById(planId);
  const employees = clampEmployees(employeesInput);
  const rawMonthly = plan.perEmployee * employees;
  const baseMonthly = Math.max(plan.minimum, rawMonthly);
  const minimumApplied = rawMonthly < plan.minimum;

  const monthlyBillingAnnualTotal = baseMonthly * 12;
  const annualBillingChargePerCycle = baseMonthly * BILLED_MONTHS_ANNUAL;
  const annualBillingAnnualTotal = annualBillingChargePerCycle; // one charge covers the full 12 months of service

  const chargePerCycle = billing === 'monthly' ? baseMonthly : annualBillingChargePerCycle;
  const annualTotal = billing === 'monthly' ? monthlyBillingAnnualTotal : annualBillingAnnualTotal;
  // The displayed "per month" headline: for annual billing this is the true average (what you'd pay
  // per month if the one annual charge were spread over the 12 months it actually covers) — strictly
  // lower than baseMonthly, which is what makes the saving visible in the headline number itself.
  const displayMonthly = billing === 'monthly' ? baseMonthly : annualBillingAnnualTotal / 12;

  return {
    planId,
    employees,
    billing,
    rawMonthly,
    baseMonthly,
    minimumApplied,
    displayMonthly,
    chargePerCycle,
    annualTotal,
    annualSavings: monthlyBillingAnnualTotal - annualBillingAnnualTotal,
    perEmployeePerMonth: displayMonthly / employees,
  };
}

export type FeatureValue = boolean | string;
export type FeatureRow = { label: string; essentiel: FeatureValue; pro: FeatureValue; hint?: string };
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
      { label: 'Campagnes de phishing et bibliothèque de scénarios', essentiel: true, pro: true },
      { label: 'Modèles d’e-mails et pages de destination, éditeur visuel', essentiel: true, pro: true },
      { label: 'Rapport de campagne (entonnoir de clics, points d’attention)', essentiel: true, pro: true },
    ],
  },
  {
    id: 'sensibilisation',
    label: 'Humely Sensibilisation',
    rows: [
      { label: 'Bibliothèque de formations et quiz', essentiel: true, pro: true },
      { label: 'Assignation manuelle des formations', essentiel: true, pro: true },
      { label: 'Assignation automatique après un clic de simulation', essentiel: false, pro: true, hint: 'En Pro, le module adapté est assigné sans action manuelle dès qu’une simulation révèle un besoin.' },
      { label: 'Relances, échéances et nouvel essai automatiques', essentiel: false, pro: true },
      { label: 'Rapports de progression sur la durée', essentiel: false, pro: true },
    ],
  },
  {
    id: 'risques-humains',
    label: 'Humely Risques Humains',
    rows: [
      { label: 'Compétences par thème et centre d’actions prioritaires', essentiel: false, pro: true, hint: 'Disponible uniquement en Pro : la vue d’ensemble croise les résultats de Simulation et de Sensibilisation.' },
      { label: 'Vue par groupe et par équipe', essentiel: false, pro: true },
    ],
  },
  {
    id: 'experience',
    label: 'Expérience collaborateur',
    rows: [
      { label: 'Espace personnel pour chaque collaborateur, sans compte à créer', essentiel: true, pro: true },
      { label: 'Gamification : XP, badges et défis', essentiel: true, pro: true },
      { label: 'Cyber League : podium, classement et « Employé Cyber du Mois », sur adhésion volontaire', essentiel: false, pro: true },
    ],
  },
  {
    id: 'securite',
    label: 'Sécurité',
    rows: [
      { label: 'Vérification des fuites de mots de passe', essentiel: 'Gratuit', pro: 'Gratuit' },
    ],
  },
];
