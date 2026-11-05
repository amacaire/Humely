import { BadRequestException, Controller, Headers, HttpCode, Post, Req, type RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from '../common/app-exception';
import { StripeClientService } from './stripe-client.service';
import { BillingService } from './billing.service';
import { stripeConfig } from './stripe.config';

/**
 * Public (no JWT — Stripe calls this, not a signed-in person) and deliberately separate from
 * BillingController: this is the ONLY place subscription.* columns are ever written (see
 * billing.service.ts's own doc comment). The Stripe signature is the entire trust boundary here — verified
 * against `req.rawBody`, the exact bytes Stripe signed (see main.ts's `rawBody: true`), never the parsed
 * `req.body`, which has already been re-serialized and would fail every signature check.
 */
@Controller('api/v1/public/stripe/webhook')
export class StripeWebhookController {
  constructor(
    private readonly stripeClient: StripeClientService,
    private readonly billing: BillingService,
  ) {}

  @Post()
  @HttpCode(200)
  async handle(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    const config = stripeConfig();
    if (!config) throw new AppException('STRIPE_NOT_CONFIGURED', 'La facturation en ligne n’est pas encore configurée.', 503);
    if (!config.webhookSecret) throw new AppException('STRIPE_WEBHOOK_NOT_CONFIGURED', 'Aucun secret de webhook configuré.', 503);
    if (!signature) throw new BadRequestException('Signature Stripe manquante.');
    if (!req.rawBody) throw new BadRequestException('Corps de requête brut manquant.');

    const stripe = this.stripeClient.require();
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.rawBody, signature, config.webhookSecret);
    } catch {
      throw new BadRequestException('Signature Stripe invalide.');
    }

    await this.billing.handleWebhookEvent(event);
    return { received: true };
  }
}
