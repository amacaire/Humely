import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { AppException } from '../common/app-exception';
import { stripeConfig } from './stripe.config';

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
      this.client = new Stripe(config.secretKey);
      this.loadedKey = config.secretKey;
    }
    return this.client;
  }
}
