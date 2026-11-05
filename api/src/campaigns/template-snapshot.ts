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
  capturedAt: string;
};

export type LandingTemplateSnapshot = {
  templateId: string;
  name: string;
  contentType: 'PLAINTEXT' | 'HTML';
  body: string;
  capturedAt: string;
};
