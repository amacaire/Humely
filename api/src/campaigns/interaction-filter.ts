// Pure module (Jest-testable): which interactions with a simulation link count as a person's behaviour.
//
// These are kept out of every rate, score and risk signal (they are still recorded, as EXCLUDED_INTERACTION, so the
// report can say how many were set aside and why). The third kind, after-reveal, is decided by TrackingService.reportSuspicious,
// which knows about the learning session:
// - automated: mail-security scanners, link previews and sandboxes open the links of incoming messages, often seconds
//   after delivery, with a bot user agent or none, sometimes with a HEAD request. Counted as clicks, they make whole
//   campaigns look like everyone clicked — and assign courses to people who never did anything.
// - late: after the observation window (the one the product already uses for "final" results and the report e-mail,
//   reports/campaign-report-timing.ts), a campaign's figures no longer move.
//
// Deliberately simple and explainable — no fingerprinting, no scoring model. A real person who clicks within seconds of
// the message arriving may be set aside: the rule errs towards not accusing someone of a click they may not have made.

import { campaignReportDueAt } from '../reports/campaign-report-timing';

/** Faster than this after the e-mail was sent, a click is treated as a scanner's: nobody reads a message that fast.
 * Overridable with TRACKING_MIN_HUMAN_CLICK_SECONDS (0 turns the speed rule off — e.g. an automated test suite that clicks
 * right after sending). */
export const AUTOMATED_CLICK_MAX_SECONDS = 20;

export function minHumanClickSeconds(env: Record<string, string | undefined> = process.env): number {
  const raw = env.TRACKING_MIN_HUMAN_CLICK_SECONDS;
  const value = raw === undefined || raw === '' ? NaN : Number(raw);
  return Number.isFinite(value) && value >= 0 && value <= 3600 ? value : AUTOMATED_CLICK_MAX_SECONDS;
}

// User agents of link scanners, previews and HTTP libraries — never a person's browser.
const BOT_USER_AGENT =
  /[a-z]*bot[/;-]|(?:^|[^a-z])bot\b|crawler|spider|slurp|preview|scanner|python|curl|wget|go-http-client|java\/|okhttp|httpclient|libwww|headless|phantomjs|axios|node-fetch|undici|barracuda|mimecast|proofpoint|safelinks|microsoft office|ms-office|ms office|skypeuripreview|facebookexternalhit|whatsapp|slackbot|discordbot/i;

/** `after-reveal`: a report made once the person had started the learning page — they already knew it was a simulation. */
export type ExclusionReason = 'automated' | 'late' | 'after-reveal';
export type InteractionKind = 'OPENED' | 'CLICKED' | 'VISITED' | 'FORM_SUBMITTED' | 'REPORTED';

export type InteractionContext = {
  kind: InteractionKind;
  method?: string;
  userAgent?: string | null;
  /** When the e-mail was sent to this person (null when unknown). */
  sentAt: Date | null;
  /** When the campaign's last e-mail was sent (null while it is still sending). */
  completedAt: Date | null;
  /** This campaign's observation window, in days (default: the product's). */
  observationDays?: number;
  now: Date;
};

export type InteractionVerdict = { counted: true } | { counted: false; reason: ExclusionReason; detail: string };

/** Only link-following interactions can come from a scanner: opens (image proxies) are left as they are — the report
 * already presents them as indicative — and a form submission or a report is an explicit action. */
const SCANNABLE: InteractionKind[] = ['CLICKED', 'VISITED'];

export function classifyInteraction(ctx: InteractionContext, minHumanSeconds = AUTOMATED_CLICK_MAX_SECONDS): InteractionVerdict {
  if (ctx.completedAt && ctx.now.getTime() > campaignReportDueAt(ctx.completedAt, ctx.observationDays).getTime()) {
    return { counted: false, reason: 'late', detail: 'after-observation-window' };
  }
  if (!SCANNABLE.includes(ctx.kind)) return { counted: true };
  if (ctx.method && ctx.method.toUpperCase() === 'HEAD') return { counted: false, reason: 'automated', detail: 'head-request' };
  const agent = ctx.userAgent?.trim() ?? '';
  if (!agent) return { counted: false, reason: 'automated', detail: 'no-user-agent' };
  if (BOT_USER_AGENT.test(agent)) return { counted: false, reason: 'automated', detail: 'scanner-user-agent' };
  if (ctx.kind === 'CLICKED' && ctx.sentAt) {
    const seconds = (ctx.now.getTime() - ctx.sentAt.getTime()) / 1000;
    if (seconds >= 0 && seconds < minHumanSeconds) return { counted: false, reason: 'automated', detail: 'too-fast-after-sending' };
  }
  return { counted: true };
}
