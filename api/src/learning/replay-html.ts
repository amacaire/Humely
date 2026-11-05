import { compileEmailHtml } from '../common/template-compiler/email-compiler';
import { sanitizeImportedTemplateHtml } from '../common/html-sanitizer';
import { formatCampaignDate, renderCampaignEmailBody } from '../common/template-renderer';
import type { ResolvedCampaignEmail } from '../campaigns/resolve-email';
import { SIMULATED_LINK, maskSimulatedLinkText, neutralizeLinks, plainTextToHtml, removeHttpEquiv, visibleText } from './engine/replay';

export type ReplayVariables = { firstName?: string | null; lastName?: string | null; companyName?: string | null; campaignName?: string | null; campaignDate?: Date | null };

/**
 * The e-mail as the person received it, ready to show in an isolated, script-less frame. It goes through the SAME steps as the
 * delivery (CampaignsService.prepareDelivery → CampaignQueueService): the stored body is compiled (CSS inlined), then personalised.
 * Then, because this HTML is going to a public page, it is sanitised once more with the widest of the project's own sanitisers (the one
 * for reviewed, imported e-mails), its links lose their destination, and nothing that tracks is added: no pixel, no real link.
 * The person's own address is never put in (`{{email}}` stays empty), as everywhere else on this public page.
 */
export function buildReplayHtml(email: ResolvedCampaignEmail, vars: ReplayVariables): string | null {
  const compiled = email.contentType === 'PLAINTEXT' ? plainTextToHtml(email.bodyHtml) : compileEmailHtml(email.bodyHtml);
  const rendered = renderCampaignEmailBody(compiled, {
    first_name: vars.firstName ?? '',
    last_name: vars.lastName ?? '',
    email: '',
    company_name: vars.companyName ?? '',
    campaign_name: vars.campaignName ?? '',
    campaign_date: formatCampaignDate(vars.campaignDate ?? new Date()),
    link: SIMULATED_LINK,
  });
  let safe: string;
  try {
    safe = sanitizeImportedTemplateHtml(rendered);
  } catch {
    // A body that fails the defence-in-depth check is never shown: the page falls back to the plain text replay.
    return null;
  }
  // Where the address is printed as text, the person saw the click-tracking URL: same shape, minus its personal part.
  const html = maskSimulatedLinkText(neutralizeLinks(removeHttpEquiv(safe)), `${(process.env.API_URL ?? 'http://localhost:3001').replace(/\/+$/, '')}/t/…`);
  return visibleText(html) || /<img\b/i.test(html) ? html : null;
}
