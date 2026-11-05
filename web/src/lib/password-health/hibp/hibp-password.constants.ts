/** Official Pwned Passwords range endpoint. No API key is needed (and none must be added) for this endpoint. */
export const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';
export const HIBP_ORIGIN = 'https://api.pwnedpasswords.com';
export const HIBP_ATTRIBUTION_URL = 'https://haveibeenpwned.com/';
export const HIBP_DOCS_URL = 'https://haveibeenpwned.com/API/v3#PwnedPasswords';
/** Number of leading SHA-1 hex characters sent to HIBP (k-anonymity). Never more. */
export const HIBP_PREFIX_LENGTH = 5;
export const HIBP_TIMEOUT_MS = 8000;
