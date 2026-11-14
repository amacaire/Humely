import { paymentFailedEmail, renderBillingEmail } from './billing-email';

const url = 'https://app.humely.io/settings/organization/subscription';

describe('billing-email', () => {
  it('says until when access is kept, when there is a grace period', () => {
    const mail = paymentFailedEmail({ orgName: 'Acme', subscriptionUrl: url, graceEndsAt: new Date('2026-11-14T10:00:00Z') });
    expect(mail.subject).toBe('Le paiement de votre abonnement Humely a échoué');
    expect(mail.text).toContain('reste ouvert jusqu’au 14 novembre 2026');
    expect(mail.text).toContain('Rien n’est supprimé');
    expect(mail.text).toContain('consultables 30 jours');
    expect(mail.html).toContain(`href="${url}"`);
  });
  it('says access is already paused when there is no grace period', () => {
    const mail = paymentFailedEmail({ orgName: 'Acme', subscriptionUrl: url, graceEndsAt: null });
    expect(mail.text).toContain('Tant que le paiement n’est pas régularisé');
    expect(mail.text).not.toContain('reste ouvert');
  });
  it('promises no retry (that is the payment provider\'s setting) and points at the one reliable action', () => {
    const mail = paymentFailedEmail({ orgName: 'Acme', subscriptionUrl: url, graceEndsAt: null });
    expect(mail.text.toLowerCase()).not.toContain('retent');
    expect(mail.text).toContain('Mettre à jour mon moyen de paiement');
  });
  it('escapes the organisation name and refuses a dangerous link', () => {
    const mail = paymentFailedEmail({ orgName: '<script>alert(1)</script>', subscriptionUrl: url, graceEndsAt: null });
    expect(mail.html).not.toContain('<script>');
    expect(() => renderBillingEmail({ subject: 's', preheader: 'p', heading: 'h', paragraphs: ['x'], cta: { label: 'go', url: 'javascript:alert(1)' }, orgName: 'o' })).toThrow();
  });
});
