/* eslint-disable */
// GENERATED FILE — DO NOT EDIT. Copy of api/src/commercial/catalog.ts, written by api/scripts/sync-commercial.mjs.
// Change the API file, then run `npm --prefix api run commercial:sync`. A Jest test fails when this copy is stale.
// THE commercial source of truth of Humely: offers, price books (tiers, floors, annual rule), what each offer includes
// (modules, features, quotas) and the commercial rules that are configuration rather than code (trial, payment grace).
//
// Zero imports on purpose, for three reasons: it is Jest-testable, the pricing engine and the entitlement resolver sit on top of it,
// and `scripts/sync-commercial.mjs` copies this file (and the engine) verbatim into `web/src/lib/commercial/`, so the marketing pricing
// page, the in-app calculator and Stripe Checkout can never disagree: they run the SAME code on the SAME data. A Jest test fails if the
// copies drift.
//
// ── What changes a price, and how ───────────────────────────────────────────────────────────────────────────────────────────────────
// Edit a price book below (amounts are in euro CENTS, no floating point), or add a new one and move `ACTIVE_PRICE_BOOK`. An existing
// subscription keeps the book it signed (`organizations.subscription_catalog_version`): changing prices never re-prices a customer
// retroactively. Everything marked VALIDATION below is a commercial decision the founder has not made yet: it is configuration, not code.

export const PRODUCT_MODULES = ['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL'] as const;
export type ProductModule = (typeof PRODUCT_MODULES)[number];

/**
 * Plans a customer can buy by itself (Stripe Checkout), at a published price that depends on the headcount. Entreprise joined them on 2026-11-17: it is priced like the
 * other two (per collaborator, graduated, monthly floor, annual = 10 months billed) up to its own self-serve ceiling (`PlanPrice.maxSelfServeEmployees`); above it, and for
 * special terms, the offer is still a quote. A negotiated CONTRACT (billing_mode = 'CONTRACT', set by Humely staff) remains possible and is never touched by self-serve billing.
 */
export const SELF_SERVE_PLAN_IDS = ['essentiel', 'pro', 'entreprise'] as const;
export type SelfServePlanId = (typeof SELF_SERVE_PLAN_IDS)[number];
/** Plans an organisation can hold. */
export const PLAN_IDS = SELF_SERVE_PLAN_IDS;
export type PlanId = (typeof PLAN_IDS)[number];
/**
 * Plans a reseller can assign to a client it bills wholesale. Entreprise is NOT one of them yet: the margin guard (a minimum net price per collaborator and per tier) has
 * no value for it, and a reseller discount on the premium plan has not been decided. A reseller client who needs Entreprise is a CONTRACT (decision, 2026-11-17).
 */
export const WHOLESALE_PLAN_IDS = ['essentiel', 'pro'] as const;
export type WholesalePlanId = (typeof WHOLESALE_PLAN_IDS)[number];

export type BillingPeriod = 'monthly' | 'annual';
export const BILLING_PERIODS: readonly BillingPeriod[] = ['monthly', 'annual'];

/** `upTo` is the LAST headcount (inclusive) the tier prices; null = no upper bound. `unitCents` is the monthly price of ONE person in that tier. */
export type Tier = { upTo: number | null; unitCents: number };
/**
 * `maxSelfServeEmployees`: this plan's own self-serve ceiling, when it differs from the book's (Entreprise is sold online up to 2 000 collaborators while the book's
 * default stops lower or higher). Above it the plan has no online price: it is a quote.
 */
export type PlanPrice = { tiers: Tier[]; floorCents: number; maxSelfServeEmployees?: number };
export type PriceBook = {
  version: string;
  status: 'ACTIVE' | 'DRAFT';
  label: string;
  currency: 'EUR';
  /** Months NOT billed when paying annually: 2 means 10 months are billed for 12 of service. */
  annualMonthsOffered: number;
  minEmployees: number;
  /** Above this headcount the self-serve price stops and the offer is a quote. A plan may set its own ceiling (`PlanPrice.maxSelfServeEmployees`). */
  maxSelfServeEmployees: number;
  plans: Record<SelfServePlanId, PlanPrice>;
};

/**
 * v1 — the prices LIVE on /tarification before this commercial system existed (2 € / 4 € / 1 € per person and per month, floors 39 € / 79 € / 19 €, one
 * tier each, 10 000 people). Nothing here is new: it is the same grid, now expressed as data. Still PROVISIONAL (never validated commercially).
 */
const BOOK_V1: PriceBook = {
  version: 'v1',
  status: 'ACTIVE',
  label: 'Grille actuelle (prix plat)',
  currency: 'EUR',
  annualMonthsOffered: 2,
  minEmployees: 1,
  maxSelfServeEmployees: 10_000,
  plans: {
    essentiel: { tiers: [{ upTo: null, unitCents: 200 }], floorCents: 3_900 },
    pro: { tiers: [{ upTo: null, unitCents: 400 }], floorCents: 7_900 },
    // Entreprise = Pro + 25 % per collaborator (5,00 € against 4,00 €), flat like the rest of this book, so it is never cheaper than Pro at any headcount (tested). Floor 149 €:
    // what 30 collaborators cost, so that a very small team does not pay the premium for features it will not use. Online up to 2 000 collaborators, a quote above.
    // PROVISIONAL like the whole book: the premium is a hypothesis (STRATEGIE_ENTREPRISE_HUMELY.md §4), not a measured willingness to pay.
    entreprise: { tiers: [{ upTo: null, unitCents: 500 }], floorCents: 14_900, maxSelfServeEmployees: 2_000 },
  },
};

/**
 * v2-proposed — the graduated grid recommended in STRATEGIE_OFFRES_COMMERCIALES_HUMELY.md §6.2. DRAFT: NOT ACTIVE, NOT PUBLISHED, NEVER USED TO CHARGE.
 * VALIDATION: it becomes real only when the founder moves `ACTIVE_PRICE_BOOK` to 'v2-proposed' (and re-syncs the web copy). It is shipped, tested
 * and previewable now so that the switch is one line, not a project.
 */
const BOOK_V2_PROPOSED: PriceBook = {
  version: 'v2-proposed',
  status: 'DRAFT',
  label: 'Grille graduée recommandée (brouillon)',
  currency: 'EUR',
  annualMonthsOffered: 2,
  minEmployees: 1,
  // Founder decision: self-serve up to 500 people, above that a quote (Entreprise). The 501–1 000 tiers of the earlier draft are gone with it.
  maxSelfServeEmployees: 500,
  plans: {
    essentiel: { tiers: [{ upTo: 50, unitCents: 200 }, { upTo: 200, unitCents: 170 }, { upTo: 500, unitCents: 140 }], floorCents: 2_900 },
    pro: { tiers: [{ upTo: 50, unitCents: 400 }, { upTo: 200, unitCents: 340 }, { upTo: 500, unitCents: 280 }], floorCents: 5_900 },
    // Entreprise = Pro + 25 % on each of Pro's three tiers (5,00 / 4,25 / 3,50 €), then two volume tiers that Pro does not have: Pro stops at 500 in this book, Entreprise carries
    // on to 2 000 (3,00 € from 501, 2,60 € from 1 001). Same 149 € floor and 2 000 ceiling as in v1.
    entreprise: {
      tiers: [{ upTo: 50, unitCents: 500 }, { upTo: 200, unitCents: 425 }, { upTo: 500, unitCents: 350 }, { upTo: 1_000, unitCents: 300 }, { upTo: 2_000, unitCents: 260 }],
      floorCents: 14_900,
      maxSelfServeEmployees: 2_000,
    },
  },
};

/** The self-serve ceiling of one plan in one book: its own when it has one, the book's otherwise. */
export function selfServeCeiling(book: PriceBook, plan: SelfServePlanId): number {
  return book.plans[plan].maxSelfServeEmployees ?? book.maxSelfServeEmployees;
}

export const PRICE_BOOKS: Record<string, PriceBook> = { [BOOK_V1.version]: BOOK_V1, [BOOK_V2_PROPOSED.version]: BOOK_V2_PROPOSED };
/** The book new subscriptions and the public site use. VALIDATION: the founder's call. */
export const ACTIVE_PRICE_BOOK = 'v1';

export function priceBook(version: string | null | undefined): PriceBook {
  const book = PRICE_BOOKS[version ?? ACTIVE_PRICE_BOOK];
  // A subscription signed under a book that no longer exists must still be priced: fall back to the active book rather than crash a billing page.
  return book ?? PRICE_BOOKS[ACTIVE_PRICE_BOOK];
}

// ── Features ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A feature is something a plan can include that is not already a whole product module. */
export const FEATURES = {
  'programs.automation': { label: 'Programmes automatiques', description: 'Une formation assignée après chaque clic, relances, échéances et nouvel essai automatiques.' },
  'risk.detail': { label: 'Risque humain détaillé', description: 'Les quatre comportements, les actions prioritaires, l’accompagnement individuel, les groupes, le suivi des interventions et le rapport direction. Essentiel garde la maturité globale et sa tendance.' },
  'password.health': { label: 'Password Health', description: 'Mesure, dans le navigateur, la solidité des mots de passe saisis sur les pages de simulation : jamais la valeur, seulement un niveau.' },
  league: { label: 'Cyber League', description: 'Podium, classement mensuel et « Employé Cyber du Mois », sur adhésion volontaire.' },
  'course.studio': { label: 'Course Studio', description: 'Créer vos propres cours, y compris à partir de votre politique de sécurité.' },
  'ai.assistant': { label: 'Assistant IA', description: 'Brouillons de cours et de modèles, résumé du risque, aide à l’analyse.' },
  'reports.archive': { label: 'Archives de rapports', description: 'Instantanés mensuels et trimestriels figés, envoyés par e-mail.' },
  'directory.sync': { label: 'Synchronisation d’annuaire', description: 'Import et mise à jour des collaborateurs depuis Microsoft Entra ID.' },
  'roles.custom': { label: 'Rôles personnalisés', description: 'Rôles et permissions fines pour votre équipe d’administration.' },
  'audit.export': { label: 'Export du journal d’audit', description: 'Le journal des actions d’administration (qui a fait quoi, quand) téléchargeable en CSV, pour un auditeur ou un dossier de conformité.' },
} as const;
export type Feature = keyof typeof FEATURES;
export const FEATURE_KEYS = Object.keys(FEATURES) as Feature[];

/**
 * Things the founder decided to sell that do not exist yet. They are deliberately NOT in any plan below: nothing can be switched on by accident, and the
 * public copy says "Disponible à la commercialisation" / "bientôt" (decision, never "en production"). When one ships it becomes a real `FEATURES` entry
 * and joins the plans listed here in one edit.
 *   vault — Humely Vault (password manager). Ships only after: independent security audit passed, closed beta without incident, written incident response.
 *   sso   — single sign-on. Must be built and tested before the first sale.
 */
/**
 * The only two wordings the public site may use for something that is decided but not yet shipped (founder decision). Never "en production", never a date, never
 * a check mark: a promise is made in words that stay true on the day they are read.
 */
export const AVAILABILITY = { atLaunch: 'Disponible à la commercialisation', soon: 'Bientôt' } as const;
export const PLANNED_FEATURES = {
  vault: { label: 'Humely Vault', plans: ['pro', 'entreprise'] as readonly PlanId[], availability: AVAILABILITY.atLaunch },
  sso: { label: 'Authentification unique (SSO)', plans: ['entreprise'] as readonly PlanId[], availability: AVAILABILITY.soon },
} as const;
/** Sentinel exists in the product but is sold only once its seven validation criteria are met (docs/integrations/sentinel-validation.md): same wording. */
export const SENTINEL_AVAILABILITY = AVAILABILITY.atLaunch;

export const MODULE_LABELS: Record<ProductModule, string> = { SIMULATOR: 'Simulation', TRAINING: 'Sensibilisation', RISK: 'Risque humain', SENTINEL: 'Sentinel' };

/** Modules that are released as a controlled beta: shown as such, never sold as finished (see SENTINEL_BETA_NOTE in docs/SENTINEL). */
export const BETA_MODULES: readonly ProductModule[] = ['SENTINEL'];

// ── Quotas ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const QUOTA_PERIODS = ['DAY', 'MONTH'] as const;
export type QuotaPeriod = (typeof QUOTA_PERIODS)[number];
export const QUOTAS = {
  /** One unit = one call to the external AI model (a chat message, a template generation, a course or template draft). */
  'ai.requests': { label: 'Requêtes IA', unit: 'requête' },
} as const;
export type QuotaKey = keyof typeof QUOTAS;
/** `null` = no limit for that window. */
export type QuotaLimits = Record<QuotaPeriod, number | null>;

/**
 * Technical safeguard applied to EVERY organisation, whatever its plan: it protects the platform's single AI key from a runaway script or a leaked
 * session; no honest usage comes near it. It is an engineering limit, not a commercial one. Adjustable here.
 */
export const AI_SAFEGUARD_DAILY = 200;

// ── What each plan includes ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type PlanEntitlements = {
  modules: readonly ProductModule[];
  features: readonly Feature[];
  quotas: Record<QuotaKey, QuotaLimits>;
};

const UNLIMITED_BUT_SAFEGUARDED: QuotaLimits = { DAY: AI_SAFEGUARD_DAILY, MONTH: null };

/**
 * What each plan includes, as decided by the founder (ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md, theme 1). One rule: Essentiel PROVES (launch campaigns, train,
 * see the global score and its trend), Pro STEERS (automation, the detail of the risk, own courses, directory sync, archives, Sentinel), Entreprise GOVERNS
 * (custom roles, contract terms; SSO once built). To move a feature between plans, edit the lists below: that is the whole change (then `commercial:sync`).
 */
const EVERYTHING = { modules: PRODUCT_MODULES, features: FEATURE_KEYS } as const;
/**
 * AI requests per month (PROVISIONAL until the cost per request is known): Essentiel 50, Pro 300 (founder decisions), Entreprise 1 000 (2026-11-17: a self-serve Entreprise
 * needs a number to be bought on, and an open-ended quota on a plan anyone can subscribe to is an open-ended cost). Organisations under a negotiated CONTRACT keep the quota
 * they always had (`CONTRACT_QUOTAS`): moving to a published price never takes something away from an existing contract.
 */
export const AI_MONTHLY_REQUESTS = { essentiel: 50, pro: 300, entreprise: 1_000 } as const;
const AI_ESSENTIEL: QuotaLimits = { DAY: AI_SAFEGUARD_DAILY, MONTH: AI_MONTHLY_REQUESTS.essentiel };
const AI_PRO: QuotaLimits = { DAY: AI_SAFEGUARD_DAILY, MONTH: AI_MONTHLY_REQUESTS.pro };
const AI_ENTREPRISE: QuotaLimits = { DAY: AI_SAFEGUARD_DAILY, MONTH: AI_MONTHLY_REQUESTS.entreprise };
/** The quotas of an organisation under a negotiated Entreprise contract: unchanged by the published Entreprise plan (only the daily technical safeguard applies; raised or lowered by grants). */
export const CONTRACT_QUOTAS: Record<QuotaKey, QuotaLimits> = { 'ai.requests': UNLIMITED_BUT_SAFEGUARDED };
export const PLAN_ENTITLEMENTS: Record<PlanId, PlanEntitlements> = {
  // Essentiel "prove": Simulation, Sensibilisation, and the global Risque humain score with its trend (no detail).
  essentiel: {
    modules: ['SIMULATOR', 'TRAINING', 'RISK'],
    features: ['ai.assistant'],
    quotas: { 'ai.requests': AI_ESSENTIEL },
  },
  // Pro "steers": everything of Essentiel plus automation, the detail of Risque humain, Course Studio, directory sync, archives, Sentinel, a larger AI quota.
  pro: {
    modules: PRODUCT_MODULES,
    features: ['programs.automation', 'league', 'risk.detail', 'password.health', 'course.studio', 'ai.assistant', 'reports.archive', 'directory.sync'],
    quotas: { 'ai.requests': AI_PRO },
  },
  // Entreprise "governs": everything of Pro plus the governance functions (custom roles, audit-log export; SSO once built) and a larger AI quota. Sold online at a published
  // price; a negotiated contract (billing_mode CONTRACT) resolves to the same functions but keeps its own quotas (CONTRACT_QUOTAS).
  entreprise: { ...EVERYTHING, quotas: { 'ai.requests': AI_ENTREPRISE } },
};

/** Which plan is the cheapest one that includes each feature / module: what an upgrade message points to. */
export const PLAN_ORDER: readonly PlanId[] = ['essentiel', 'pro', 'entreprise'];
export function cheapestPlanWith(kind: 'module' | 'feature', key: string): PlanId | null {
  for (const plan of PLAN_ORDER) {
    const e = PLAN_ENTITLEMENTS[plan];
    const has = kind === 'module' ? (e.modules as readonly string[]).includes(key) : (e.features as readonly string[]).includes(key);
    if (has) return plan;
  }
  return null;
}

/** Trial and legacy (never-billed) organisations get the whole product: a prospect must be able to judge the best of it. */
/** The trial's AI quota is Pro's: the whole product to judge, but never an open-ended cost. */
export const TRIAL_ENTITLEMENTS: PlanEntitlements = { ...EVERYTHING, quotas: { 'ai.requests': AI_PRO } };

// ── Commercial rules held as configuration ────────────────────────────────────────────────────────────────────────────────────────

export const COMMERCIAL_RULES = {
  /** Length of the free trial. Mirrored by modules/subscription-access.ts (TRIAL_PERIOD_DAYS), which re-exports this value. No card is asked, no payment is ever triggered by the trial. */
  trialDays: 14,
  /**
   * Days an organisation keeps its access after a failed renewal (Stripe status `past_due`) before the product locks.
   * Founder decision: 7 days, active because the payment-failed e-mail now exists (billing/billing-email.ts): a grace period nobody is told about is no grace. 0 = lock immediately.
   */
  paymentGraceDays: 7,
  /** VALIDATION: null = no cap on the number of people during the trial (status quo). A number would cap how many collaborators a trial can create. */
  trialMaxEmployees: null as number | null,
  /**
   * What changing the headcount of a running subscription charges, as Stripe's `proration_behavior`:
   * 'create_prorations' = the extra people are charged, pro rata, from the day they are added (prospective, never retroactive; the customer sees
   * the amount before confirming); 'none' = the change takes effect at the next renewal with nothing charged now.
   * VALIDATION: the founder's call and the contract's wording.
   */
  seatChangeProration: 'create_prorations' as 'create_prorations' | 'none',
  /**
   * Whether the retail monthly FLOOR (29 € / 59 € in the recommended book) applies to a client billed WHOLESALE through a partner. Founder decision: yes. A
   * client's wholesale price is the public price WITH its floor, minus the tier's discount: a tiny client never costs less than the floor minus the discount.
   */
  wholesaleApplyFloor: true,
  /**
   * Payment methods offered at Checkout (founder decision: card and SEPA direct debit, the norm for French B2B). SEPA is asynchronous: how Stripe reports the
   * subscription while the first debit is pending MUST be checked in Stripe test mode before the first sale (see FACTURATION_HUMELY.md).
   */
  paymentMethodTypes: ['card', 'sepa_debit'] as readonly ('card' | 'sepa_debit')[],
  /**
   * Most recipients one campaign may have DURING THE TRIAL (founder decision: 50). It protects the sending reputation, not the product: what a prospect needs to
   * judge Humely fits well inside it. A subscribed organisation has no such cap. (Not a headcount cap: the trial still accepts any number of collaborators.)
   */
  trialMaxRecipientsPerCampaign: 50,
  /**
   * Days the data stays CONSULTABLE after the trial ended without a subscription (founder decision: 30). Nothing can be created, launched or sent in that time; reading,
   * exporting and subscribing stay possible. After it, the product closes (402) and the data is kept, never deleted.
   */
  readOnlyDaysAfterTrial: 30,
  /** Days before the end of the trial at which the owner is notified in the application. */
  trialReminderDays: [3, 1] as readonly number[],
};

// ── Marketing copy (read by the public pricing page; kept next to the prices it describes) ──────────────────────────────────────────

/** `role`: the one word that says what the plan is for (Essentiel proves, Pro steers, Entreprise governs): the first thing a visitor reads on its card. */
export type PlanMarketing = { name: string; role: string; tagline: string; highlight: boolean; includes: string[]; ctaLabel: string };

export const PLAN_MARKETING: Record<PlanId, PlanMarketing> = {
  essentiel: {
    name: 'Essentiel',
    role: 'Lancer',
    tagline: 'Pour lancer une sensibilisation sérieuse sans y consacrer de temps.',
    highlight: false,
    includes: [
      'Campagnes de phishing et scénarios prêts à l’emploi',
      'Modèles d’e-mails et pages de destination',
      'Bibliothèque de formations et quiz',
      'Assignation manuelle des formations',
      'Espace personnel pour chaque collaborateur, sans compte à créer',
      'Gamification : XP, badges et défis',
      'Rapports de campagne et de formation',
      'Score de risque humain global et sa tendance',
      `Assistant IA : ${AI_MONTHLY_REQUESTS.essentiel} requêtes par mois`,
    ],
    ctaLabel: 'Essayer Essentiel 14 jours',
  },
  pro: {
    name: 'Pro',
    role: 'Piloter',
    tagline: 'Pour automatiser la formation et piloter le risque humain dans la durée.',
    highlight: true,
    includes: [
      'Tout ce qui est inclus dans Essentiel',
      'Programmes automatiques : formation assignée après chaque clic',
      'Relances, échéances et nouvel essai automatiques',
      'Humely Risques Humains détaillé : quatre comportements, actions prioritaires, accompagnement individuel, rapport direction',
      'Cyber League : podium, classement et « Employé Cyber du Mois », sur adhésion volontaire',
      'Vue par groupe et par équipe',
      'Course Studio : créez vos propres cours',
      'Synchronisation d’annuaire Microsoft Entra ID',
      'Archives de rapports mensuels et trimestriels',
      'Password Health : solidité des mots de passe saisis en simulation',
      `Assistant IA : ${AI_MONTHLY_REQUESTS.pro} requêtes par mois`,
      'Rapports de progression sur la durée',
      `Humely Sentinel, sécurité des comptes Microsoft 365 : ${SENTINEL_AVAILABILITY.toLowerCase()}`,
      `Humely Vault, gestionnaire de mots de passe : ${PLANNED_FEATURES.vault.availability.toLowerCase()}`,
    ],
    ctaLabel: 'Essayer Pro 14 jours',
  },
  // Entreprise copy: what exists today is listed as such; what is decided but not shipped (SSO) carries its availability wording. No service level, no certification, no DPA
  // (a contract document is not listed as a feature until it exists and is ready to sign). The terms above the self-serve ceiling are told by the pricing page, not listed here.
  entreprise: {
    name: 'Entreprise',
    role: 'Gouverner',
    tagline: 'Pour les organisations qui doivent encadrer les accès, rendre des comptes et former à grande échelle.',
    highlight: false,
    includes: [
      'Tout ce qui est inclus dans Pro',
      'Rôles personnalisés et permissions fines',
      'Export du journal d’audit en CSV',
      `Assistant IA : ${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois`,
      `Authentification unique (SSO) : ${PLANNED_FEATURES.sso.availability.toLowerCase()}`,
    ],
    ctaLabel: 'Essayer Entreprise 14 jours',
  },
};
