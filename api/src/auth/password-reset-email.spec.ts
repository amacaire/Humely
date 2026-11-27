import { renderPasswordChangedEmail, renderPasswordResetEmail } from './password-reset-email';

describe('password reset e-mails', () => {
  it('carries the one-time link, printed in clear, and how long it works', () => {
    const mail = renderPasswordResetEmail({ url: 'https://app.humely.io/reset-password?token=abc_DEF-123', minutes: 30 });
    expect(mail.subject).toBe('Humely · Réinitialiser votre mot de passe');
    expect(mail.html).toContain('href="https://app.humely.io/reset-password?token=abc_DEF-123"');
    expect(mail.text).toContain('https://app.humely.io/reset-password?token=abc_DEF-123');
    expect(mail.text).toContain('pendant 30 minutes');
    expect(mail.text).toContain('ignorez cet e-mail');
    expect(mail.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull();
    expect(mail.html).not.toMatch(/<script/);
  });
  it('refuses a link that is not a plain http(s) URL', () => {
    expect(() => renderPasswordResetEmail({ url: 'javascript:alert(1)', minutes: 30 })).toThrow();
    expect(() => renderPasswordResetEmail({ url: 'https://x.io/"><script>', minutes: 30 })).toThrow();
  });
  it('confirms the change, says every session was closed, and what to do if it was not you', () => {
    const mail = renderPasswordChangedEmail({ at: new Date('2026-10-24T08:30:00Z') });
    expect(mail.subject.startsWith('[Sécurité]')).toBe(true);
    expect(mail.text).toContain('24 octobre 2026');
    expect(mail.text).toContain('sessions ouvertes ont été fermées');
    expect(mail.text).toContain('Si ce n’était pas vous');
  });
});
