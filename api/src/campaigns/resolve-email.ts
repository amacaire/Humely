// Pure module (Jest-testable): which e-mail a campaign really sends. The delivery (CampaignsService.prepareDelivery) and the page
// that replays the message to the person afterwards (learning/) both read it from here, so they can never show two different
// messages for one campaign.
import type { EmailTemplateSnapshot } from './template-snapshot';

export type ResolvedCampaignEmail = {
  subject: string;
  senderName: string;
  bodyHtml: string;
  contentType: 'PLAINTEXT' | 'HTML';
  /** Plain-text alternative (library templates). */
  text?: string;
};

export type EmailSources = {
  /** The immutable scenario version frozen when the campaign was created. */
  scenarioVersion: { subject: string; senderName: string; bodyHtml: string; library?: unknown } | null;
  /** The e-mail template frozen when the campaign was created (null for a campaign that predates the snapshot). */
  snapshot: EmailTemplateSnapshot | null;
  /** The live template row: only a fallback for a campaign created before snapshots existed. */
  liveTemplate: { subject: string; name: string; body: string; contentType: 'PLAINTEXT' | 'HTML' } | null;
};

/** An e-mail template, when the campaign has one, overrides the scenario's own content; the scenario otherwise supplies it. */
export function resolveCampaignEmail(sources: EmailSources): ResolvedCampaignEmail | null {
  let email: ResolvedCampaignEmail | null = null;
  const version = sources.scenarioVersion;
  if (version) {
    email = { subject: version.subject, senderName: version.senderName, bodyHtml: version.bodyHtml, contentType: 'HTML', text: (version.library as { emailText?: string } | null | undefined)?.emailText };
  }
  const { snapshot, liveTemplate } = sources;
  if (snapshot) {
    email = { subject: snapshot.subject, senderName: snapshot.name, bodyHtml: snapshot.body, contentType: snapshot.contentType, ...(snapshot.text ? { text: snapshot.text } : {}) };
  } else if (liveTemplate) {
    email = { subject: liveTemplate.subject, senderName: liveTemplate.name, bodyHtml: liveTemplate.body, contentType: liveTemplate.contentType };
  }
  return email;
}
