import { Injectable } from '@nestjs/common';
import { EXPOSURE_V1, buildLookupUrl, parseLookup, type LookupResult } from './hackmyip';

/**
 * A source of "is this address in a known data breach?". The service depends on this interface only: another provider
 * (Have I Been Pwned, a paid feed…) is a new class, not a rewrite.
 */
export interface BreachProvider {
  readonly name: string;
  check(email: string): Promise<LookupResult>;
}
export const BREACH_PROVIDER = Symbol('BREACH_PROVIDER');

/**
 * HackMyIP (`GET /api/breach?email=…`, a wrapper over XposedOrNot). Free, no key, rate-limited, no SLA.
 * The address travels in the query string (that is how the API is made): it can therefore appear in the provider's own logs — which is
 * why the feature is an explicit, recorded opt-in (see ExposureService.enable). THIS code never logs an address, a response body or a
 * service name.
 */
@Injectable()
export class HackMyIpBreachProvider implements BreachProvider {
  readonly name = 'HACKMYIP';

  async check(email: string): Promise<LookupResult> {
    // Overridable (tests, a self-hosted mirror); the host is fixed otherwise — nothing user-controlled ever reaches the URL host.
    const base = process.env.BREACH_API_BASE_URL || 'https://hackmyip.com';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EXPOSURE_V1.requestTimeoutMs);
    try {
      const response = await fetch(buildLookupUrl(base, email), { signal: controller.signal, redirect: 'error', headers: { accept: 'application/json', 'user-agent': 'Humely-ExposureCheck/1' } });
      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      return parseLookup(response.status, body, response.headers.get('retry-after'));
    } catch (error) {
      return { outcome: 'UNAVAILABLE', reason: (error as Error).name === 'AbortError' ? 'TIMEOUT' : 'NETWORK' };
    } finally {
      clearTimeout(timer);
    }
  }
}
