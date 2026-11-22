import { checkPasswordExposure } from './hibp/hibp-password.service';
import type { HibpPasswordCheckResult } from './hibp/hibp-password.types';

/** What the screen may show about a leak check. No hash, no prefix, no password: only the outcome. */
export type BreachState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'clean' }
  | { status: 'found'; count: number }
  | { status: 'unavailable' };

/** Wait for a pause in typing before asking: a person typing 12 characters must not cause 12 requests. */
export const BREACH_DEBOUNCE_MS = 800;
/** Below this, the password is trivially weak whatever the answer, and a request would be pure noise. */
export const BREACH_MIN_LENGTH = 4;

type Check = (password: string, options: { signal: AbortSignal }) => Promise<HibpPasswordCheckResult>;

/**
 * Decides WHEN to ask Pwned Passwords. One check at a time: every new value cancels the pending timer and aborts the request in flight, so a fast
 * or repeated typing sends at most one request per pause. The value is held only while a check is waiting or running, so "Réessayer" works, and
 * is dropped as soon as the outcome is known (except "unavailable", which keeps it for the retry) or the field is cleared. Not React: it reports
 * through `onState`, which keeps it testable with fake timers.
 */
export class BreachChecker {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private controller: AbortController | undefined;
  private waiting: string | null = null;

  constructor(
    private readonly onState: (state: BreachState) => void,
    private readonly check: Check = checkPasswordExposure,
    private readonly debounceMs = BREACH_DEBOUNCE_MS,
  ) {}

  /** `immediate` skips the pause (a paste, a generated password, a retry). */
  schedule(password: string, { enabled = true, immediate = false }: { enabled?: boolean; immediate?: boolean } = {}): void {
    this.cancel();
    if (!enabled || [...password].length < BREACH_MIN_LENGTH) {
      this.onState({ status: 'idle' });
      return;
    }
    this.waiting = password;
    this.onState({ status: 'checking' });
    this.timer = setTimeout(() => void this.run(password), immediate ? 0 : this.debounceMs);
  }

  retry(): void {
    if (this.waiting !== null) this.schedule(this.waiting, { immediate: true });
  }

  /** The field was cleared or the check turned off: forget everything. */
  reset(): void {
    this.cancel();
    this.waiting = null;
    this.onState({ status: 'idle' });
  }

  /** Stops any work without announcing anything (the screen is going away). */
  dispose(): void {
    this.cancel();
    this.waiting = null;
  }

  private cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.controller?.abort();
    this.controller = undefined;
  }

  private async run(password: string): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    try {
      const result = await this.check(password, { signal: controller.signal });
      if (controller.signal.aborted) return;
      this.waiting = null;
      this.onState(result.compromised ? { status: 'found', count: result.occurrenceCount } : { status: 'clean' });
    } catch {
      // Any failure is "unavailable", never "clean". The value is kept so the retry button can ask again.
      if (!controller.signal.aborted) this.onState({ status: 'unavailable' });
    }
  }
}
