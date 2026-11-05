// Pure module (Jest-testable): who a rate limit counts against.
export const IP_THROTTLER = 'ip';

export function throttlerTrackerKey(throttlerName: string | undefined, tokenHash: string | null, ip: string): string {
  return tokenHash && throttlerName !== IP_THROTTLER ? `token:${tokenHash}` : `ip:${ip}`;
}

/** TRUST_PROXY = how many reverse proxies stand in front of the API. Unset or invalid: none, so a forwarded address is never believed. */
export function trustProxyHops(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value.trim())) return null;
  const hops = Number(value);
  return hops > 0 ? hops : null;
}
