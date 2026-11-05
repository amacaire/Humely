import { renderPortalLinkEmail } from './portal-link-email';

const base = { orgName: 'Acme', firstName: 'Camille', url: 'https://app.humely.io/mon-espace/abc' };

describe('the "Mon espace" link e-mail', () => {
  it('prints the link in clear, in HTML and text', () => {
    const mail = renderPortalLinkEmail(base);
    expect(mail.html).toContain('href="https://app.humely.io/mon-espace/abc"');
    expect(mail.html).toContain('>https://app.humely.io/mon-espace/abc<');
    expect(mail.text).toContain('https://app.humely.io/mon-espace/abc');
    expect(mail.subject).toContain('Acme');
  });

  it('refuses anything but a plain web link', () => {
    expect(() => renderPortalLinkEmail({ ...base, url: 'javascript:alert(1)' })).toThrow();
  });

  it('escapes what comes from the organisation or the person', () => {
    const mail = renderPortalLinkEmail({ ...base, firstName: '<script>x</script>', orgName: 'A&B' });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('A&amp;B');
  });

  it('never uses an urgent tone and tells what to do in doubt', () => {
    const mail = renderPortalLinkEmail(base);
    expect(mail.text).not.toMatch(/urgent|immédiatement|dernier délai/i);
    expect(mail.text).toContain('ne cliquez pas');
  });
});
