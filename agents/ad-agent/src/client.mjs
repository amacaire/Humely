import { createHash, createHmac, createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';

const signingString = (method, path, timestamp, rawBody) => `${method.toUpperCase()}\n${path}\n${timestamp}\n${createHash('sha256').update(rawBody).digest('hex')}`;

/** Protocol 1 (agents enrolled before 1.1.0): HMAC with a secret Humely also holds. Same construction as the server's (api/src/sentinel/engine/ad-protocol.ts). */
export function signRequest(secret, method, path, timestamp, rawBody) {
  return createHmac('sha256', secret).update(signingString(method, path, timestamp, rawBody)).digest('hex');
}

/** Protocol 2 (SEC-03): Ed25519 with this agent's private key, which never leaves the machine. Humely only knows the public key. */
export function signRequestEd25519(privateKeyPem, method, path, timestamp, rawBody) {
  return sign(null, Buffer.from(signingString(method, path, timestamp, rawBody)), createPrivateKey(privateKeyPem)).toString('base64url');
}

/** A new identity for enrolment: the private key (PKCS#8 PEM) stays in the credential file, the public key (base64 SPKI) goes to Humely. */
export function newAgentKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), privateKey: privateKey.export({ format: 'pem', type: 'pkcs8' }) };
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
/** Shared by every client of the process: a client made after another (after a key rotation, say) must not reuse a timestamp already accepted. */
let processLastTimestamp = 0;
const TLS_CODES = /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER|ERR_TLS|ERR_SSL|DEPTH_ZERO|HOSTNAME|ALTNAME/;

/** What went wrong below HTTP, as a stable code: the cause chain of fetch() carries the system error. TLS failures are not retried: they do not heal. */
export function classifyNetworkError(error) {
  for (let cause = error, depth = 0; cause && depth < 5; cause = cause.cause, depth += 1) {
    const code = String(cause.code ?? '');
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_NONAME') return 'DNS_FAILURE';
    if (TLS_CODES.test(code)) return 'TLS_CERTIFICATE_INVALID';
  }
  return 'NETWORK';
}
const PREFIX = '/api/v1/sentinel/agent';

/**
 * The agent's only way out. Each response is treated as an acknowledgement: nothing in one is ever interpreted as an instruction, and there is no code path here or elsewhere
 * in the agent that would write to the directory or run something received.
 */
export class HumelyClient {
  #secret;
  #privateKey;

  constructor({ apiUrl, agentId, secret, privateKey, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now(), maxAttempts = 5 }) {
    assertSafeApiUrl(apiUrl);
    this.apiUrl = apiUrl.replace(/\/$/, '');
    this.agentId = agentId;
    this.#secret = secret;
    this.#privateKey = privateKey;
    this.fetchImpl = fetchImpl;
    this.sleep = sleep;
    this.now = now;
    this.maxAttempts = maxAttempts;
  }

  /** Strictly increasing: the server refuses any timestamp not after the last one it accepted. */
  #timestamp() {
    processLastTimestamp = Math.max(this.now(), processLastTimestamp + 1);
    return String(processLastTimestamp);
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
        headers['x-humely-signature'] = this.#privateKey ? signRequestEd25519(this.#privateKey, 'POST', path, timestamp, raw) : signRequest(this.#secret, 'POST', path, timestamp, raw);
      }
      let response;
      try {
        response = await this.fetchImpl(`${this.apiUrl}${path}`, { method: 'POST', headers, body: raw === '' ? undefined : raw, signal: AbortSignal.timeout(60_000) });
      } catch (error) {
        const code = classifyNetworkError(error);
        if (attempt >= this.maxAttempts || code === 'TLS_CERTIFICATE_INVALID') throw Object.assign(new Error('Humely is unreachable'), { code, cause: error });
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
      throw new ApiError(response.status, payload?.code ?? payload?.error?.code);
    }
  }

  /** `machine` ({ hostname, machineId }) is optional: it lets Humely show which machine an agent runs on and replace, not duplicate, a reinstalled one. */
  enroll(enrollmentToken, agentVersion, publicKey, machine = {}) {
    const body = { enrollmentToken, agentVersion, publicKey };
    if (machine.hostname) body.hostname = machine.hostname;
    if (machine.machineId) body.machineId = machine.machineId;
    return this.#send('/enroll', body);
  }
  /** Signed with the current key (or the protocol 1 secret): Humely then knows only the new public key. */
  rotateKey(publicKey) {
    return this.#send('/rotate-key', { publicKey });
  }
  /** Uninstall: the agent ends its own identity, so that Humely shows it as uninstalled rather than silent. */
  deregister() {
    return this.#send('/deregister', { reason: 'UNINSTALLED' });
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
