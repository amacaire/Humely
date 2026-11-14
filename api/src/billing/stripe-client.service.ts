import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { AppException } from '../common/app-exception';
import { stripeConfig } from './stripe.config';

/**
 * Automated tests only: `STRIPE_API_TEST_BASE_URL=http://127.0.0.1:PORT` points the SDK at a local mock server (api/test/mock-stripe-server.mjs) so the
 * billing flows run without any real Stripe account or payment. Ignored in production and for any host that is not loopback — same pattern as
 * SENTINEL_GRAPH_TEST_HOST. A real key never reaches a non-Stripe host.
 */
function testEndpoint(): { host: string; port: number; protocol: 'http' | 'https' } | null {
  const raw = process.env.STRIPE_API_TEST_BASE_URL;
  if (!raw || process.env.NODE_ENV === 'production') return null;
  try {
    const url = new URL(raw);
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') return null;
    return { host: url.hostname, port: Number(url.port) || 80, protocol: url.protocol === 'https:' ? 'https' : 'http' };
  } catch {
    return null;
  }
}

/** The one place a Stripe SDK instance is constructed. `require()` throws AppException('STRIPE_NOT_CONFIGURED', ...,
 * 503) rather than letting every caller re-check — the same shape as SmtpConfigService's own "not configured yet"
 * guard (see web/src/lib/api.ts's isSmtpNotConfigured for the client-side mirror of this exact pattern). */
@Injectable()
export class StripeClientService {
  private client: Stripe | null = null;
  private loadedKey: string | null = null;

  configured(): boolean {
    return stripeConfig() !== null;
  }

  require(): Stripe {
    const config = stripeConfig();
    if (!config) throw new AppException('STRIPE_NOT_CONFIGURED', 'La facturation en ligne n’est pas encore configurée.', 503);
    // Rebuilt only if the key actually changed (tests/hot-reload swap env vars) — not on every call.
    if (!this.client || this.loadedKey !== config.secretKey) {
      this.client = new Stripe(config.secretKey, testEndpoint() ?? {});
      this.loadedKey = config.secretKey;
    }
    return this.client;
  }
}
