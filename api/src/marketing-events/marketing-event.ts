// A closed whitelist of events the public marketing site is allowed to log, plus the property keys each one may
// carry — the same discipline as training/course-content.ts: a pure, dependency-free validator so a malformed or
// hostile payload from an anonymous visitor can never reach the database as free-form input. Every event here exists
// to answer one specific question from the growth audit (see each comment); add a new one only when it answers a
// question like that, never "just in case".

export const MARKETING_EVENT_NAMES = [
  // A marketing or auth page rendered. Answers: which pages get traffic at all.
  'page_view',
  // A plan's CTA was clicked on /tarification. Answers: which plan/headcount configuration people actually want,
  // before they ever reach the signup form.
  'pricing_cta_clicked',
  // The "which plan fits me" questionnaire reached a recommendation. Answers: is this tool actually used.
  'pricing_advisor_completed',
  // The signup form was submitted, and what happened next. Answers: the real visit → account conversion rate,
  // and whether failures are a meaningful source of drop-off.
  'signup_submitted',
  'signup_succeeded',
  'signup_failed',
  // The /contact form was submitted successfully. Answers: which topic drives contact volume (product question,
  // pricing, partner inquiry), the one signal the growth audit flagged as entirely missing.
  'contact_submitted',
  // The studio demonstration of /produits/simulation was used (sent once per page, at the first interaction, with its kind).
  // Answers: do visitors actually try the editor on the page, and what do they touch first.
  'studio_demo_used',
  // Its « Créer le mien » button was clicked, and whether the e-mail had been personalised first. Answers: does trying the
  // editor lead to the sign-up. Never what was typed: only that something was.
  'studio_demo_cta_clicked',
  // The guided tour of /produits/simulation (« Visite guidée ») was started, and from which chapter. Answers: do visitors open it.
  'simulation_tour_started',
  // It was followed to its end (the « Terminer la visite » of the report chapter). Answers: does it hold attention to the end.
  'simulation_tour_finished',
  // One of its calls to action was clicked, which one, and whether the tour had been finished. Answers: does the tour lead to the sign-up.
  'simulation_tour_cta_clicked',
] as const;

export type MarketingEventName = (typeof MARKETING_EVENT_NAMES)[number];

const MAX_PATH_LENGTH = 300;
const MAX_REFERRER_LENGTH = 300;
const SESSION_ID_PATTERN = /^[a-zA-Z0-9-]{8,36}$/;

// Every property any event may carry, and how to validate it — deliberately small and enumerated rather than a
// generic "any JSON object": the server decides what's a legitimate property, never the client.
type PropertyValidator = (v: unknown) => boolean;
const isShortString = (max: number): PropertyValidator => (v) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isPlanId = (v: unknown) => v === 'essentiel' || v === 'pro' || v === 'entreprise';
const isBillingPeriod = (v: unknown) => v === 'monthly' || v === 'annual';
const isPositiveInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000;
// Mirrors CONTACT_TOPICS in contact/contact-message.ts — hand-kept in sync, same as isPlanId mirrors pricing.ts.
const isBoolean = (v: unknown) => typeof v === 'boolean';
const isStudioDemoAction = (v: unknown) => v === 'situation' || v === 'company' || v === 'first_name' || v === 'colour' || v === 'device' || v === 'view' || v === 'block';
// Mirrors CHAPTERS in web/src/components/marketing/tour/tour-model.ts — hand-kept in sync.
const isTourChapter = (v: unknown) => v === 'scenario' || v === 'destinataires' || v === 'envoi' || v === 'reception' || v === 'lecon' || v === 'resultats';
const isTourCta = (v: unknown) => v === 'signup' || v === 'quote';
const isContactTopic = (v: unknown) => v === 'partenaire' || v === 'tarification' || v === 'devis' || v === 'produit' || v === 'autre';

const EVENT_PROPERTIES: Record<MarketingEventName, Record<string, PropertyValidator>> = {
  page_view: {},
  pricing_cta_clicked: { plan: isPlanId, employees: isPositiveInt, billing: isBillingPeriod },
  pricing_advisor_completed: { plan: isPlanId },
  signup_submitted: {},
  signup_succeeded: {},
  signup_failed: { reason: isShortString(200) },
  contact_submitted: { topic: isContactTopic },
  studio_demo_used: { action: isStudioDemoAction },
  studio_demo_cta_clicked: { personalised: isBoolean },
  simulation_tour_started: { chapter: isTourChapter },
  simulation_tour_finished: {},
  simulation_tour_cta_clicked: { cta: isTourCta, completed: isBoolean },
};

export class MarketingEventError extends Error {}

export type ValidatedMarketingEvent = {
  name: MarketingEventName;
  path: string | null;
  referrer: string | null;
  sessionId: string;
  properties: Record<string, string | number | boolean>;
};

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Throws on anything outside the whitelist above — an unknown event name, an unexpected property, or a property of
 * the wrong shape. Never partially accepts a payload; the caller converts this to a 400. */
export function validateMarketingEvent(input: unknown): ValidatedMarketingEvent {
  if (!isPlainObject(input)) throw new MarketingEventError('Événement invalide.');
  if (!(MARKETING_EVENT_NAMES as readonly string[]).includes(input.name as string)) throw new MarketingEventError('Événement inconnu.');
  const name = input.name as MarketingEventName;

  const path = input.path === undefined || input.path === null ? null : input.path;
  if (path !== null && !isShortString(MAX_PATH_LENGTH)(path)) throw new MarketingEventError('path invalide.');

  const referrer = input.referrer === undefined || input.referrer === null ? null : input.referrer;
  if (referrer !== null && !isShortString(MAX_REFERRER_LENGTH)(referrer)) throw new MarketingEventError('referrer invalide.');

  if (typeof input.sessionId !== 'string' || !SESSION_ID_PATTERN.test(input.sessionId)) throw new MarketingEventError('sessionId invalide.');

  const allowed = EVENT_PROPERTIES[name];
  const rawProperties = input.properties;
  const properties: Record<string, string | number | boolean> = {};
  if (rawProperties !== undefined && rawProperties !== null) {
    if (!isPlainObject(rawProperties)) throw new MarketingEventError('properties invalide.');
    for (const key of Object.keys(rawProperties)) {
      const validator = allowed[key];
      if (!validator) throw new MarketingEventError(`Propriété non autorisée pour ${name}: ${key}.`);
      const value = rawProperties[key];
      if (!validator(value)) throw new MarketingEventError(`Valeur invalide pour ${name}.${key}.`);
      properties[key] = value as string | number | boolean;
    }
  }

  return { name, path: path as string | null, referrer: referrer as string | null, sessionId: input.sessionId, properties };
}
