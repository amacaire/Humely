// The e-mail sent to an organization's configured recipients when a new periodic report is generated. A PURE module (no Nest/DB) so the exact markup can be unit-tested —
// built on the shared e-mail design system (common/email-kit). Unlike the course e-mail, this is admin-facing (the organization's own security/IT team notifying itself), so
// there is no "how to recognize this e-mail is legitimate" box — that concern is specific to an e-mail asking an EMPLOYEE to click a personal link.
import { HUMELY_LOGO, STANDARD_FOOTER, assertSafeUrl, button, emailDocument, esc, eyebrow, fallbackLink, metrics, oneLine, paragraphHtml, plainText, strong, title as titleBlock } from '../common/email-kit/email-kit';

export type ReportReadyData = {
  orgName: string;
  reportName: string;
  periodLabel: string;
  clickRatePercent: number | null;
  reportRatePercent: number | null;
  awarenessScore: number | null;
  url: string;
};

export function renderReportReadyEmail(data: ReportReadyData): { subject: string; html: string; text: string } {
  const url = assertSafeUrl(data.url, 'Lien de rapport invalide.');
  const org = oneLine(data.orgName);
  const name = oneLine(data.reportName);
  const subject = `${org} · ${name} disponible`;
  const figures = [
    ...(data.clickRatePercent !== null ? [{ label: 'Taux de clic', value: `${data.clickRatePercent} %` }] : []),
    ...(data.reportRatePercent !== null ? [{ label: 'Taux de signalement', value: `${data.reportRatePercent} %` }] : []),
    ...(data.awarenessScore !== null ? [{ label: 'Score de sensibilisation', value: `${data.awarenessScore}/100` }] : []),
  ];
  const html = emailDocument({
    title: subject,
    preheader: `Votre ${data.periodLabel} est prêt à consulter dans Humely.`,
    logo: HUMELY_LOGO,
    blocks: [
      eyebrow('Nouveau rapport'),
      titleBlock(name),
      paragraphHtml(`Le rapport de sensibilisation au phishing de ${strong(org)} pour ${esc(oneLine(data.periodLabel))} est prêt.`, { top: 20 }),
      metrics(figures),
      button('Voir le rapport', url),
      fallbackLink(url),
    ],
    footer: [`Vous recevez cet e-mail car l’envoi automatique des rapports est activé pour ${esc(org)} sur Humely.`, 'Configurable depuis Rapports → Archives des rapports.', STANDARD_FOOTER[1]],
  });
  const text = plainText([
    `${name} — ${org}`,
    `Le rapport de sensibilisation au phishing de ${org} pour ${data.periodLabel} est prêt.`,
    figures.map((f) => `${f.label} : ${f.value}`),
    ['Pour le consulter :', url],
    `— ${org}, via Humely`,
  ]);
  return { subject, html, text };
}
