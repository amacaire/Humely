import { createHash, createHmac } from 'node:crypto';

/** Same construction as the server's (api/src/sentinel/engine/ad-protocol.ts). */
export function signRequest(secret, method, path, timestamp, rawBody) {
  const digest = createHash('sha256').update(rawBody).digest('hex');
  return createHmac('sha256', secret).update(`${method.toUpperCase()}\n${path}\n${timestamp}\n${digest}`).digest('hex');
}

export class ApiError extends Error {
  constructor(status, code) {
    super(`Humely answered ${status}${code ? ` (${code})` : ''}`);
    this.status = status;
    this.code = code;
  }
}

/** TLS is not optional: the transport carries the directory's inventory. Plain HTTP is only tolerated on loopback, for tests. */
export function assertSafeApiUrl(apiUrl) {
  const url = new URL(apiUrl);
  if (url.protocol === 'https:') return;
  if (url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost')) return;
  throw new Error('apiUrl must use https');
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const PREFIX = '/api/v1/sentinel/agent';

/**
 * The agent's only way out. Each response is treated as an acknowledgement: nothing in one is ever interpreted as an instruction, and there is no code path here or elsewhere
 * in the agent that would write to the directory or run something received.
 */
export class HumelyClient {
  #secret;
  #lastTimestamp = 0;

  constructor({ apiUrl, agentId, secret, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), maxAttempts = 5 }) {
    assertSafeApiUrl(apiUrl);
    this.apiUrl = apiUrl.replace(/\/$/, '');
    this.agentId = agentId;
    this.#secret = secret;
    this.fetchImpl = fetchImpl;
    this.sleep = sleep;
    this.now = now;
    this.maxAttempts = maxAttempts;
  }

  /** Strictly increasing: the server refuses any timestamp not after the last one it accepted. */
  #timestamp() {
    this.#lastTimestamp = Math.max(this.now(), this.#lastTimestamp + 1);
    return String(this.#lastTimestamp);
  }

  async #send(route, body) {
    const path = `${PREFIX}${route}`;
    const raw = body === undefined ? '' : JSON.stringify(body);
    for (let attempt = 1; ; attempt += 1) {
      const headers = { 'content-type': 'application/json' };
      if (this.agentId) {
        const timestamp = this.#timestamp();
        headers['x-humely-agent-id'] = this.agentId;
        headers['x-humely-timestamp'] = timestamp;
        headers['x-humely-signature'] = signRequest(this.#secret, 'POST', path, timestamp, raw);
      }
      let response;
      try {
        response = await this.fetchImpl(`${this.apiUrl}${path}`, { method: 'POST', headers, body: raw === '' ? undefined : raw, signal: AbortSignal.timeout(60_000) });
      } catch (error) {
        if (attempt >= this.maxAttempts) throw Object.assign(new Error('Humely is unreachable'), { code: 'NETWORK', cause: error });
        await this.sleep(1000 * 2 ** attempt);
        continue;
      }
      if (response.ok) return response.json().catch(() => ({}));
      if (RETRYABLE.has(response.status) && attempt < this.maxAttempts) {
        const retryAfter = Number(response.headers.get?.('retry-after'));
        await this.sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 120) * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      const payload = await response.json().catch(() => null);
      throw new ApiError(response.status, payload?.code);
    }
  }

  enroll(enrollmentToken, agentVersion) {
    return this.#send('/enroll', { enrollmentToken, agentVersion });
  }
  heartbeat(body) {
    return this.#send('/heartbeat', body);
  }
  startRun() {
    return this.#send('/runs');
  }
  sendChunk(runId, chunk) {
    return this.#send(`/runs/${runId}/chunks`, chunk);
  }
  complete(runId, completion) {
    return this.#send(`/runs/${runId}/complete`, completion);
  }
  fail(runId, errorCode) {
    return this.#send(`/runs/${runId}/fail`, { errorCode });
  }
}
