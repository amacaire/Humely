import { sha1Hex } from '../hashing/sha1.service';
import { HIBP_PREFIX_LENGTH, HIBP_RANGE_URL, HIBP_TIMEOUT_MS } from './hibp-password.constants';
import { HibpError, type HibpCheckOptions, type HibpPasswordCheckResult } from './hibp-password.types';

const HEX_PREFIX = /^[0-9A-F]{5}$/;
const LINE = /^([0-9A-F]{35}):(\d+)$/;

/** Parses a range response. Padding rows (count 0) are ignored; anything malformed is an error, never "safe". */
export function parseRangeResponse(body: string): Map<string, number> {
  const suffixes = new Map<string, number>();
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = LINE.exec(line.toUpperCase());
    if (!match) throw new HibpError('PARSER_ERROR');
    const count = Number(match[2]);
    if (count > 0) suffixes.set(match[1], count);
  }
  return suffixes;
}

/**
 * Pwned Passwords k-anonymity check, entirely in the browser:
 *   SHA-1 locally → send ONLY the first 5 hex chars → compare the 35-char suffix locally.
 * The full hash and the password never appear in a URL, header or body, and are not returned.
 * "HIBP unreachable" is an ERROR, never "not compromised".
 */
export async function checkPasswordExposure(password: string, options: HibpCheckOptions = {}): Promise<HibpPasswordCheckResult> {
  const doFetch = options.fetchImpl ?? globalThis.fetch;
  if (!doFetch) throw new HibpError('NETWORK_ERROR');
  if (options.signal?.aborted) throw new HibpError('ABORTED');

  const fullHash = await sha1Hex(password);
  const prefix = fullHash.slice(0, HIBP_PREFIX_LENGTH);
  const suffix = fullHash.slice(HIBP_PREFIX_LENGTH);
  if (!HEX_PREFIX.test(prefix)) throw new HibpError('INVALID_RESPONSE');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, options.timeoutMs ?? HIBP_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });

  let body: string;
  try {
    // Add-Padding hides the real number of matches in the response. No cookies, no referrer, no stored copy.
    // (A browser does not let a page set its own User-Agent: the browser's standard one is sent.)
    const response = await doFetch(`${HIBP_RANGE_URL}${prefix}`, {
      method: 'GET',
      headers: { 'Add-Padding': 'true' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new HibpError('HIBP_UNAVAILABLE');
    body = await response.text();
  } catch (error) {
    if (error instanceof HibpError) throw error;
    if (timedOut) throw new HibpError('TIMEOUT');
    if (options.signal?.aborted || (error as Error)?.name === 'AbortError') throw new HibpError('ABORTED');
    throw new HibpError('NETWORK_ERROR');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
  }

  if (typeof body !== 'string') throw new HibpError('INVALID_RESPONSE');
  const count = parseRangeResponse(body).get(suffix) ?? 0;
  return { compromised: count > 0, occurrenceCount: count };
}
