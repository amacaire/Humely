// Pure module (Jest-testable). Password Health analyses passwords ONLY in the browser: the server never receives a
// password, a hash or a hash prefix. These settings are just feature flags per organisation.
//
// The only surviving feature is the campaign one below: simulated login pages measuring, in the browser, how strong
// the value typed into them was. The standalone "check your own password" tool and its usage analytics have been
// retired (it invited people to type a real password into the product itself — the wrong message for a security
// awareness tool to send) — this file no longer carries its settings, event vocabulary or insights builder.

export interface PasswordHealthSettings {
  /**
   * Opt-in. Simulated login pages measure, IN THE BROWSER, how strong the typed value is and report ONE of five coarse levels
   * (never the value, never a hash). Off by default: it touches what employees type, so an organisation must choose it
   * knowingly (and inform its staff / representatives as its own rules require).
   */
  campaignStrengthEnabled: boolean;
  /**
   * Second opt-in, only meaningful with the one above. Off = the level goes only into an anonymous campaign counter.
   * On = the level is ALSO attached to the person who typed it, so the organisation can support them (never the value).
   */
  campaignStrengthIdentified: boolean;
}

export const DEFAULT_PASSWORD_HEALTH_SETTINGS: PasswordHealthSettings = { campaignStrengthEnabled: false, campaignStrengthIdentified: false };

const KEYS = ['campaignStrengthEnabled', 'campaignStrengthIdentified'] as const;

/** Never trusts input: unknown keys are dropped, mistyped values fall back to the default. */
export function sanitizePasswordHealthSettings(raw: unknown): PasswordHealthSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_PASSWORD_HEALTH_SETTINGS };
  for (const key of KEYS) if (typeof src[key] === 'boolean') out[key] = src[key] as boolean;
  return out;
}

/** What the browser is allowed to do given the settings — `campaignStrengthIdentified` only takes effect once the
 * measurement itself is on. */
export function effectivePasswordHealthConfig(s: PasswordHealthSettings) {
  return { campaignStrengthEnabled: s.campaignStrengthEnabled, campaignStrengthIdentified: s.campaignStrengthEnabled && s.campaignStrengthIdentified };
}

export const STRENGTH_LEVELS = ['VERY_WEAK', 'WEAK', 'FAIR', 'STRONG', 'VERY_STRONG'] as const;

// ---------------------------------------------------------------------------------------------------------------------
// Campaign password-strength (anonymous, campaign-level) — the one surviving mechanism.
// ---------------------------------------------------------------------------------------------------------------------

/** Closed vocabulary: the ONLY thing a landing page may report. */
export const CAMPAIGN_STRENGTH_LEVELS = STRENGTH_LEVELS;
/** Below this many measurements the distribution could single out one person: nothing is shown. */
export const MIN_MEASUREMENTS_FOR_CAMPAIGN_STRENGTH = 5;

/** `minimum` is lowered to 1 in identified mode: people are named there, so a threshold protects no one. */
export function buildCampaignStrength(counts: Record<string, number>, minimum = MIN_MEASUREMENTS_FOR_CAMPAIGN_STRENGTH) {
  const total = CAMPAIGN_STRENGTH_LEVELS.reduce((sum, level) => sum + (counts[level] ?? 0), 0);
  if (total < Math.max(1, minimum)) return { available: false as const, minimum, measured: total };
  const pct = (n: number) => Math.round((n / total) * 100);
  const weak = (counts.VERY_WEAK ?? 0) + (counts.WEAK ?? 0);
  const strong = (counts.STRONG ?? 0) + (counts.VERY_STRONG ?? 0);
  return {
    available: true as const,
    measured: total,
    distribution: CAMPAIGN_STRENGTH_LEVELS.map((level) => ({ level, percent: pct(counts[level] ?? 0) })),
    weakPercent: pct(weak),
    strongPercent: pct(strong),
  };
}
