import { paymentFailedEmail } from '../../billing/billing-email';
import { trialEmail } from '../../billing/trial-emails';
import type { TrialStep } from '../../billing/trial-sequence';
import { renderPasswordChangedEmail, renderPasswordResetEmail } from '../../auth/password-reset-email';
import { renderPortalLinkEmail, renderPortalLinksEmail } from '../../employees/portal-link-email';
import { renderLeagueRecapEmail } from '../../gamification/league-recap-email';
import { renderSecurityAlertEmail } from '../../organizations/security-alert-email';
import { renderDailyDigest } from '../../portfolio/portfolio-alerts';
import { renderPortfolioDigest } from '../../portfolio/portfolio-report';
import { renderCampaignReportEmail } from '../../reports/campaign-report-email';
import { renderReportReadyEmail } from '../../reports/report-ready-email';
import { renderCourseInviteEmail, type CourseInviteData } from '../../training/course-invite-email';
import { renderInvitationEmail } from '../../users/invitation-email';

type Mail = { subject: string; html: string; text: string };

const invite: CourseInviteData = {
  orgName: 'Humely Demo', firstName: 'Alexis', courseTitle: 'Comprendre le phishing', category: 'Phishing',
  description: 'Pourquoi un email de phishing convainc, comment reconnaître ses signaux, et les réflexes à appliquer avant d’agir.',
  durationMinutes: 7, difficulty: 'BEGINNER', questionCount: 7,
  url: 'https://app.example.com/cours/E4P7EOOtHkUUDzd4Ppg8y-ht1mlO0r_fcpVBLozts6U', portalUrl: 'https://app.example.com/mon-espace',
};

/** Sample data for every message, including the awkward ones (very long values, nothing optional). Shared by the preview CLI and the compatibility spec. */
export function samples(): Record<string, Mail> {
  return {
    'course-invite': renderCourseInviteEmail(invite),
    'course-invite-reminder': renderCourseInviteEmail({ ...invite, reminder: true }),
    'course-invite-minimal': renderCourseInviteEmail({ orgName: 'Acme', firstName: '—', courseTitle: 'Charte', url: 'https://app.example.com/cours/x' }),
    'course-invite-extreme': renderCourseInviteEmail({
      ...invite, orgName: 'Cabinet Dupont-Delacroix & Associés, Expertise comptable et conseil', firstName: 'Anne-Charlotte-Marie',
      courseTitle: 'Reconnaître et signaler les tentatives d’hameçonnage ciblé visant la direction financière et les services comptables',
      description: 'mot '.repeat(120), url: `https://app.example.com/cours/${'A'.repeat(180)}`, customBody: 'Un message personnalisé assez long pour tenir sur plusieurs lignes dans un téléphone.\n\nEt un second paragraphe.',
    }),
    'password-reset': renderPasswordResetEmail({ url: 'https://app.example.com/reset-password?token=Xk3pQ9v2LrT7aBnYcD4eFgHjKm8sWuZ1', minutes: 30 }),
    'password-changed': renderPasswordChangedEmail({ at: new Date('2026-11-24T08:30:00Z') }),
    invitation: renderInvitationEmail({ url: 'https://app.example.com/invitation/Xk3pQ9v2LrT7aBnYcD4eFgHjKm8sWuZ1', organizationName: 'Humely Demo', inviterName: 'Clara Martin', roleLabel: 'Administrateur', days: 7, accountExists: false }),
    'portal-link': renderPortalLinkEmail({ orgName: 'Humely Demo', firstName: 'Alexis', url: 'https://app.example.com/mon-espace/Xk3pQ9v2LrT7aBnYcD4eFgHjKm8sWuZ1' }),
    'portal-links': renderPortalLinksEmail({ firstName: 'Alexis', spaces: [{ orgName: 'Humely Demo', url: 'https://app.example.com/mon-espace/Xk3pQ9v2LrT7aBnYcD4eFgHjKm8sWuZ1' }, { orgName: 'WIDIP', url: 'https://app.example.com/mon-espace/Yb7nM2qWsE5tRz9uHc3dFgJkL8pVxA4o' }, { orgName: 'WIDIP (2)', url: 'https://app.example.com/mon-espace/Zc8oN3rXtF6uSa0vId4eGhKlM9qWyB5p' }] }),
    'security-alert': renderSecurityAlertEmail({ orgName: 'Humely Demo', title: 'La double authentification n’est plus obligatoire', lines: ['Les membres peuvent désormais se connecter sans second facteur.'], actorEmail: 'owner@example.com', at: new Date('2026-11-24T10:00:00Z'), url: 'https://app.example.com/settings/organization/security' }),
    'report-ready': renderReportReadyEmail({ orgName: 'Humely Demo', reportName: 'Rapport mensuel — octobre 2026', periodLabel: 'octobre 2026', clickRatePercent: 12, reportRatePercent: 34, awarenessScore: 78, url: 'https://app.example.com/reports/archive/abc-123' }),
    'report-ready-no-figures': renderReportReadyEmail({ orgName: 'Humely Demo', reportName: 'Rapport mensuel — octobre 2026', periodLabel: 'octobre 2026', clickRatePercent: null, reportRatePercent: null, awarenessScore: null, url: 'https://app.example.com/reports/archive/abc-123' }),
    'campaign-report': renderCampaignReportEmail({ orgName: 'Humely Demo', campaignName: 'Facture fournisseur — Q4', clickRatePercent: 12, reportRatePercent: 34, awarenessScore: 78, url: 'https://app.example.com/campaigns/abc-123/report' }),
    'billing-payment-failed': paymentFailedEmail({ orgName: 'Humely Demo', subscriptionUrl: 'https://app.example.com/settings/organization/subscription', graceEndsAt: new Date('2026-12-04T10:00:00Z') }),
    ...Object.fromEntries((['WELCOME', 'MIDWAY', 'ENDING_3', 'ENDING_1', 'ENDED'] as TrialStep[]).map((step) => [`trial-${step.toLowerCase()}`, trialEmail(step, { orgName: 'Humely Demo', appUrl: 'https://app.example.com', subscriptionUrl: 'https://app.example.com/settings/organization/subscription', trialDays: 14, readOnlyDays: 30, trialEndsAt: new Date('2026-12-08T10:00:00Z'), readOnlyEndsAt: new Date('2027-01-07T10:00:00Z'), nextStepTitle: 'Lancer une première simulation', activationPercent: 40 })])),
    'league-recap': renderLeagueRecapEmail({
      orgName: 'Humely Demo', firstName: 'Alexis', seasonLabel: 'octobre 2026', nextSeasonLabel: 'novembre 2026', score: 128, previousScore: 95,
      actions: [{ label: 'Phishing signalé', count: 2 }, { label: 'Formation terminée', count: 1 }], rank: { rank: 2, total: 14 }, onPodium: true, title: false,
      collective: { percent: 42, target: 50, reached: false }, teamChallenges: [{ title: 'Signaler 20 e-mails suspects', reached: true }, { title: 'Terminer la formation MFA', reached: false }],
      spaceUrl: 'https://api.example.com/api/v1/public/league-recap/t/go', unsubscribeUrl: 'https://app.example.com/recap/t',
    }),
    'portfolio-daily': renderDailyDigest({ firstName: 'Zoé', dateLabel: '24 novembre', fresh: [{ name: 'Cabinet Dupont', message: 'Risque 80/100 (seuil 70)', severity: 'critical' }, { name: 'Boulangerie Martin', message: 'Paiement en retard', severity: 'critical' }], openCount: 3, url: 'https://app.example.com/organizations/alerts' }),
    'portfolio-monthly': renderPortfolioDigest({
      firstName: 'Zoé', periodLabel: 'octobre 2026', excluded: 2, url: 'https://app.example.com/organizations',
      attention: [{ name: 'Cabinet Dupont', reasons: ['Paiement en retard', 'Risque en hausse'] }],
      summary: { clients: 6, measured: 5, insufficient: 1, masked: 0, none: 0, averageScore: 62, medianScore: 60, totals: { clickRate: 14, reportRate: 31, trainingRate: 72 } as never, improving: 3, deteriorating: 1, stable: 1, byLevel: {}, highestRisk: [{ organizationId: 'x', name: 'Cabinet Dupont', score: 81, level: 'HIGH' }] },
    }),
  };
}
