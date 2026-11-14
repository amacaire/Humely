import Stripe from 'stripe';
import { portalConfigurationParams } from './stripe-params';

/**
 * One-off: creates the Stripe customer-portal configuration Humely wants (payment method, invoices, billing details, cancellation at the end of the period;
 * NO change of plan, see portalConfigurationParams) and prints its id, to be kept in STRIPE_PORTAL_CONFIGURATION_ID. Dry run unless --apply. Never prints a key.
 * A live key is refused unless --allow-live is given: the first run belongs in Stripe's TEST mode (decision: a test-mode pass before any sale).
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/billing/stripe-portal-config-cli.ts [--apply] [--allow-live]
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const allowLive = process.argv.includes('--allow-live');
  const returnUrl = `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '')}/settings/organization/subscription`;
  const params = portalConfigurationParams({ returnUrl });
  console.log('Portal configuration that would be created:');
  console.log(JSON.stringify(params, null, 2));
  if (!apply) { console.log('Dry run: nothing sent to Stripe. Re-run with --apply.'); return; }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set.');
  if (key.startsWith('sk_live_') && !allowLive) throw new Error('A LIVE Stripe key is set: run this in test mode first, or pass --allow-live knowingly.');
  const stripe = new Stripe(key);
  const created = await stripe.billingPortal.configurations.create(params);
  console.log(`Created portal configuration: ${created.id}`);
  console.log('Keep it as STRIPE_PORTAL_CONFIGURATION_ID in the API environment (it is not a secret).');
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
