import { apiFetch } from './api';

/**
 * Reads an address that answers an empty body (not a JSON `null`) when there is nothing to return — an organisation that has not set something up
 * yet. The JSON reader refuses an empty body; here that case is the answer "nothing", and any other failure still is one.
 */
export async function apiFetchNullable<T>(path: string): Promise<T | null> {
  try {
    return await apiFetch<T | null>(path);
  } catch (cause) {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  }
}
