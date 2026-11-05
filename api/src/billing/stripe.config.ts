/** Same "null when unconfigured" pattern as integrations/microsoft/microsoft.config.ts — Stripe is optional:
 * without a key, billing endpoints answer "not configured" (503) instead of crashing the whole API on boot. */
export type StripeConfig = {
  secretKey: string;
  /** Null until a webhook endpoint exists for this key (Stripe CLI locally, or the Dashboard once deployed)
   * — see stripe-webhook.controller.ts, which refuses every event without it rather than skip verification. */
  webhookSecret: string | null;
};

export function stripeConfig(): StripeConfig | null {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) return null;
  return { secretKey, webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || null };
}
