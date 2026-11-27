import { renderPortalLinkEmail, renderPortalLinksEmail } from './portal-link-email';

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

describe('the e-mail for an address known to several organisations', () => {
  const data = { firstName: 'Camille', spaces: [{ orgName: 'Humely Demo', url: 'https://app.humely.io/mon-espace/aaa' }, { orgName: 'WIDIP', url: 'https://app.humely.io/mon-espace/bbb' }] };
  it('has one button and one printed link per organisation, each named', () => {
    const mail = renderPortalLinksEmail(data);
    for (const space of data.spaces) {
      expect(mail.html).toContain(`href="${space.url}"`);
      expect(mail.html).toContain(`Ouvrir mon espace chez ${space.orgName}`);
      expect(mail.text).toContain(space.url);
      expect(mail.text).toContain(space.orgName);
    }
    expect(mail.subject).toContain('Le lien de votre espace de formation');
    expect(mail.subject).toContain('2 organisations');
  });
  it('keeps the same safety rules: plain links only, escaped names, a way out in case of doubt, nothing but the embedded logo as an image', () => {
    expect(() => renderPortalLinksEmail({ ...data, spaces: [{ orgName: 'A', url: 'javascript:alert(1)' }] })).toThrow();
    const mail = renderPortalLinksEmail({ ...data, spaces: [{ orgName: '<b>X</b>', url: 'https://a.test/1' }, { orgName: 'Y', url: 'https://a.test/2' }] });
    expect(mail.html).not.toContain('<b>X</b>');
    expect(mail.text).toContain('ne cliquez pas');
    expect(mail.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull();
  });
});
