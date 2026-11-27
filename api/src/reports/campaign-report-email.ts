// The e-mail sent to an organization's configured recipients once a phishing simulation campaign's observation window is over (CAMPAIGN_REPORT_OBSERVATION_DAYS after its last
// sending — see campaign-report-timing.ts), with the PDF report attached. A PURE module (no Nest/DB), built on the shared e-mail design system (common/email-kit) — the
// campaign-completion counterpart to report-ready-email.ts: same admin-facing audience, same "no legitimacy box" choice, different trigger and an attachment as well as a link.
import { HUMELY_LOGO, STANDARD_FOOTER, assertSafeUrl, button, emailDocument, esc, eyebrow, fallbackLink, metrics, oneLine, paragraphHtml, plainText, strong, title as titleBlock } from '../common/email-kit/email-kit';
import { CAMPAIGN_REPORT_OBSERVATION_DAYS } from './campaign-report-timing';

export type CampaignReportReadyData = {
  orgName: string;
  campaignName: string;
  clickRatePercent: number | null;
  reportRatePercent: number | null;
  awarenessScore: number | null;
  url: string;
  /** This campaign's observation window (default: the product's). */
  observationDays?: number;
};

export function renderCampaignReportEmail(data: CampaignReportReadyData): { subject: string; html: string; text: string } {
  const days = data.observationDays ?? CAMPAIGN_REPORT_OBSERVATION_DAYS;
  const dayWord = `${days} jour${days > 1 ? 's' : ''}`;
  const after = `${dayWord} après la fin de l’envoi`;
  const url = assertSafeUrl(data.url, 'Lien de rapport invalide.');
  const org = oneLine(data.orgName);
  const campaign = oneLine(data.campaignName);
  const subject = `${org} · Rapport de campagne « ${campaign} »`;
  const figures = [
    ...(data.clickRatePercent !== null ? [{ label: 'Taux de clic', value: `${data.clickRatePercent} %` }] : []),
    ...(data.reportRatePercent !== null ? [{ label: 'Taux de signalement', value: `${data.reportRatePercent} %` }] : []),
    ...(data.awarenessScore !== null ? [{ label: 'Score de sensibilisation', value: `${data.awarenessScore}/100` }] : []),
  ];
  const lead = (name: string) => `Voici les résultats de la campagne de simulation de phishing de ${name}, ${after} : le temps pour les destinataires d’ouvrir, de cliquer ou de signaler. Le rapport PDF complet est joint à cet e-mail.`;
  const html = emailDocument({
    title: subject,
    preheader: `Résultats de la campagne « ${campaign} », ${after} — le rapport PDF est joint à cet e-mail.`,
    logo: HUMELY_LOGO,
    blocks: [
      eyebrow(`Résultats à ${dayWord}`),
      titleBlock(campaign),
      paragraphHtml(lead(strong(org)), { top: 20 }),
      metrics(figures),
      button('Voir le rapport en ligne', url),
      fallbackLink(url),
    ],
    footer: [`Vous recevez cet e-mail car l’envoi automatique du rapport de campagne est activé pour ${esc(org)} sur Humely.`, 'Configurable depuis Rapports → Archives des rapports.', STANDARD_FOOTER[1]],
  });
  const text = plainText([
    `${campaign} — ${org}`,
    lead(org),
    figures.map((f) => `${f.label} : ${f.value}`),
    ['Pour le consulter en ligne :', url],
    `— ${org}, via Humely`,
  ]);
  return { subject, html, text };
}
