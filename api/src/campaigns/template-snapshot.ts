/**
 * What CampaignsService.create() freezes into campaigns.emailTemplateSnapshot /
 * landingPageTemplateSnapshot at creation time, and what TrackingService/prepareDelivery read back
 * — see the comment on those columns in db/schema.ts for why this exists (template immutability).
 */
export type EmailTemplateSnapshot = {
  templateId: string;
  name: string;
  subject: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
  /** The plain-text alternative frozen with the body (visual templates only; older snapshots have none). */
  text?: string;
  capturedAt: string;
};

export type LandingTemplateSnapshot = {
  templateId: string;
  name: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
  capturedAt: string;
  /** The second page of a two-page login journey, frozen with the first. Absent = a single-page journey (every campaign created before). */
  next?: { templateId: string; name: string; contentType: 'PLAINTEXT' | 'HTML'; body: string };
};
