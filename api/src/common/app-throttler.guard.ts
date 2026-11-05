import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { throttlerTrackerKey } from './throttler-tracker';

type RequestProps = Parameters<ThrottlerGuard['handleRequest']>[0];

/**
 * The one rate limiter of the API. On a route holding a personal token (`:token`), the route's own limit counts per token: people
 * behind one company network never share a budget. The `ip` throttler still caps each route per address, so trying many tokens from
 * one place stays bounded. Everywhere else, both count per address.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected errorMessage = 'Trop de requêtes. Réessayez dans une minute.';

  protected async handleRequest(props: RequestProps): Promise<boolean> {
    const { req } = this.getRequestResponse(props.context) as { req: { ip?: string; params?: Record<string, string> } };
    const token = req.params?.token;
    const tracker = throttlerTrackerKey(props.throttler.name, token ? createHash('sha256').update(token).digest('hex') : null, req.ip ?? '');
    return super.handleRequest({ ...props, getTracker: () => Promise.resolve(tracker) });
  }
}
