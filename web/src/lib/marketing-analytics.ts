import { publicApiFetch } from './api';

// First-party, privacy-by-design audience measurement for the public marketing site and the signup funnel — see
// api/src/db/schema.ts's doc comment on `marketingEvents` for the full reasoning. The one rule that makes this
// exempt from needing a cookie-consent banner: `sessionId` lives ONLY in sessionStorage, never localStorage and
// never a cookie — it's gone the moment the tab closes, so it can never link two separate visits together. Never
// store anything here that could identify a person (no email, no name, no IP — the server doesn't log IP either).

const SESSION_KEY = 'humely_marketing_session';

function getSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    let id = window.sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    // Private browsing / blocked storage: tracking simply doesn't happen for this visitor, never a thrown error.
    return null;
  }
}

export type MarketingEventName = 'page_view' | 'pricing_cta_clicked' | 'pricing_advisor_completed' | 'signup_submitted' | 'signup_succeeded' | 'signup_failed' | 'contact_submitted' | 'studio_demo_used' | 'studio_demo_cta_clicked' | 'simulation_tour_started' | 'simulation_tour_finished' | 'simulation_tour_cta_clicked';

/** Fire-and-forget: never throws, never blocks the UI, never delays a navigation. `keepalive` lets the request
 * survive the page already unloading (e.g. a pricing CTA that navigates to /signup in the same click). The server
 * re-validates everything against its own closed whitelist (api/src/marketing-events/marketing-event.ts) — a
 * tampered or malformed call from here is simply rejected, never trusted. */
export function trackMarketingEvent(name: MarketingEventName, properties?: Record<string, string | number | boolean>) {
  const sessionId = getSessionId();
  if (!sessionId) return;
  void publicApiFetch('/public/marketing-events', {
    method: 'POST',
    body: JSON.stringify({ name, sessionId, path: window.location.pathname, referrer: document.referrer || undefined, properties }),
    keepalive: true,
  }).catch(() => undefined);
}
