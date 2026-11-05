export type HibpErrorCode = 'NETWORK_ERROR' | 'HIBP_UNAVAILABLE' | 'INVALID_RESPONSE' | 'TIMEOUT' | 'ABORTED' | 'PARSER_ERROR';

/** What the UI may know. Deliberately no hash, no prefix, no suffix list, no password. */
export interface HibpPasswordCheckResult {
  compromised: boolean;
  occurrenceCount: number;
}

export class HibpError extends Error {
  constructor(readonly code: HibpErrorCode) {
    // The message is the code only: an error can never carry request details into a log or a report.
    super(code);
    this.name = 'HibpError';
  }
}

export interface HibpCheckOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
}
