import { SIMULATED_ANCHOR, SIMULATED_LINK, maskSimulatedLinkText, neutralizeLinks, plainTextToHtml, removeHttpEquiv, visibleText } from './replay';

describe('replay of the received e-mail', () => {
  it('turns every link into an inert one, and marks only the simulation\'s own', () => {
    const html = `<p><a style="color:#fff" href="${SIMULATED_LINK}" target="_blank">Voir</a> <a href="https://exemple.fr/doc?x=1&amp;y=2">Doc</a> <a href="mailto:a@b.fr">Écrire</a></p>`;
    const out = neutralizeLinks(html);
    expect(out).toContain(`href="${SIMULATED_ANCHOR}"`);
    expect(out).not.toContain('humely-simulated-link');
    expect(out).not.toContain('exemple.fr');
    expect(out).not.toContain('mailto');
    expect(out).toContain('>Voir</a>');
    expect(out).toContain('style="color:#fff"');
    expect(out.match(/href="#"/g)).toHaveLength(2);
  });

  it('leaves what is not a link alone, and an anchor without a destination too', () => {
    const html = '<img src="https://exemple.fr/logo.png" alt="Logo"><a name="top">x</a><p>href="https://exemple.fr"</p>';
    expect(neutralizeLinks(html)).toBe(html);
  });

  it('writes a plain-text message the way it was sent: escaped, with line breaks', () => {
    expect(plainTextToHtml('Bonjour <b>Alex</b>\nMerci & à bientôt')).toBe('Bonjour &lt;b&gt;Alex&lt;/b&gt;<br/>Merci &amp; à bientôt');
  });

  it('prints the link as the person saw it, without the personal part, wherever it is shown as text', () => {
    const html = neutralizeLinks(`<a href="${SIMULATED_LINK}">${SIMULATED_LINK}</a><br/>Renouvelez : ${SIMULATED_LINK}`);
    const out = maskSimulatedLinkText(html, 'https://api.exemple.fr/t/…');
    expect(out).toBe(`<a href="${SIMULATED_ANCHOR}">https://api.exemple.fr/t/…</a><br/>Renouvelez : https://api.exemple.fr/t/…`);
    expect(out).not.toContain('humely-simulated-link');
  });

  it('removes the instructions that make a browser leave the page, and keeps the other meta tags', () => {
    const html = '<meta charset="utf-8"><meta http-equiv="refresh" content="0;url=https://x.fr"><meta name="viewport" content="width=device-width"><p>Bonjour</p>';
    expect(removeHttpEquiv(html)).toBe('<meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>Bonjour</p>');
  });

  it('reads the visible text only', () => {
    expect(visibleText('<html><head><style>p{color:red}</style><title>t</title></head><body><p>Bonjour&nbsp;<b>Alex</b></p></body></html>')).toBe('Bonjour Alex');
  });
});
