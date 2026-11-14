import { checkTestRecipient, testBanner, testLimitReached, TEST_SENDS_PER_HOUR, wrapEmailDocument } from './email-document';

describe('wrapEmailDocument', () => {
  it('adds doctype, language, viewport and an escaped title around the fragment', () => {
    const html = wrapEmailDocument({ body: '<p>x</p>', subject: 'A <b> & B', language: 'en', backgroundColor: '#f3f4f6' });
    expect(html.startsWith('<!doctype html><html lang="en">')).toBe(true);
    expect(html).toContain('name="viewport"');
    expect(html).toContain('<title>A &lt;b&gt; &amp; B</title>');
    expect(html).toContain('background-color:#f3f4f6');
    expect(html).toContain('<body style="margin:0;padding:0;background-color:#f3f4f6"><p>x</p></body>');
  });
  it('never lets a language or a colour break out of its attribute', () => {
    const html = wrapEmailDocument({ body: '', subject: 's', language: '"><script>', backgroundColor: 'red;}</style>' });
    expect(html).toContain('lang="fr"');
    expect(html).not.toContain('<script>');
    expect(html).toContain('background-color:#ffffff');
  });
});

describe('test messages', () => {
  it('announces itself and escapes the sender', () => {
    expect(testBanner('a@b.fr')).toContain('Message de test');
    expect(testBanner('<x>@b.fr')).not.toContain('<x>');
  });
  it('accepts the author or a member, case-insensitively, and nobody else', () => {
    const allowed = ['Alice@Exemple.fr', 'bob@exemple.fr'];
    expect(checkTestRecipient(' alice@exemple.fr ', allowed)).toEqual({ ok: true, address: 'alice@exemple.fr' });
    expect(checkTestRecipient('stranger@autre.com', allowed)).toMatchObject({ ok: false });
    expect(checkTestRecipient('not an address', allowed)).toEqual({ ok: false, reason: 'Adresse e-mail invalide.' });
    expect(checkTestRecipient('a@b.fr, c@d.fr', ['a@b.fr, c@d.fr'])).toMatchObject({ ok: false });
  });
  it('stops at the hourly limit', () => {
    expect(testLimitReached(TEST_SENDS_PER_HOUR - 1)).toBe(false);
    expect(testLimitReached(TEST_SENDS_PER_HOUR)).toBe(true);
  });
});
