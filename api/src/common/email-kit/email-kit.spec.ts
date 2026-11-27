import { EMAIL_COLORS, HUMELY_LOGO_CID, assertSafeUrl, button, emailDocument, esc, fallbackLink, metrics, oneLine, truncate } from './email-kit';
import { humelyLogoAttachment } from './humely-logo';
import { samples } from './preview-samples';

// Relative luminance / contrast ratio of two #RRGGBB colours (WCAG 2.x).
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

describe('email kit — helpers', () => {
  it('escapes the five dangerous characters and flattens line breaks', () => {
    expect(esc(`<a href="x" onclick='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
    expect(oneLine('a\r\nb c   d')).toBe('a b c d');
    expect(truncate('abcdef', 4)).toBe('abc…');
  });
  it('accepts plain http(s) links only', () => {
    expect(assertSafeUrl('https://x.test/a?b=1')).toBe('https://x.test/a?b=1');
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x', '', 'https://x.test/"onmouseover="a', 'https://x.test/a b']) expect(() => assertSafeUrl(bad)).toThrow();
  });
  it('builds a button that works in Outlook (VML) and everywhere else (a link), with the same address', () => {
    const html = button('Commencer', 'https://x.test/c?a=1&b=2');
    expect(html).toContain('<!--[if mso]>');
    expect(html).toContain('v:roundrect');
    expect(html.match(/href="https:\/\/x\.test\/c\?a=1&amp;b=2"/g)).toHaveLength(2);
    expect(html).toContain('<!--[if !mso]><!-->');
    expect(() => button('x', 'javascript:alert(1)')).toThrow();
  });
  it('prints the address in clear, breakable, under the button', () => {
    const html = fallbackLink('https://x.test/' + 'a'.repeat(200));
    expect(html).toContain('word-break:break-all');
    expect(html).toContain('Copiez ce lien');
  });
  it('lays four figures out as a 2 × 2 grid and three as one row', () => {
    const four = metrics([1, 2, 3, 4].map((n) => ({ label: `L${n}`, value: `${n}` })));
    const three = metrics([1, 2, 3].map((n) => ({ label: `L${n}`, value: `${n}` })));
    expect(four.match(/<tr><td width/g)).toHaveLength(2);
    expect(three.match(/<tr><td width/g)).toHaveLength(1);
    expect(metrics([])).toBe('');
  });
  it('shows the alt text when the logo is blocked, and never an empty alt', () => {
    const doc = emailDocument({ title: 't', preheader: 'p', logo: { cid: HUMELY_LOGO_CID, alt: '', kind: 'humely' }, blocks: [], footer: [] });
    expect(doc).toContain('alt="Humely"');
  });
  it('ships the Humely logo as a small PNG attachment under the cid the markup refers to', () => {
    const logo = humelyLogoAttachment();
    expect(logo).not.toBeNull();
    expect(logo!.cid).toBe(HUMELY_LOGO_CID);
    expect(logo!.content.subarray(1, 4).toString()).toBe('PNG');
    expect(logo!.content.length).toBeLessThan(20_000);
  });
});

describe('email kit — colours', () => {
  const C = EMAIL_COLORS;
  it.each([
    ['body text on the sheet', C.body, C.sheet],
    ['muted text on the sheet', C.muted, C.sheet],
    ['ink on the sheet', C.ink, C.sheet],
    ['links on the sheet', C.link, C.sheet],
    ['the alert label on the sheet', C.alert, C.sheet],
    ['body text in the tinted boxes', C.body, C.tint],
    ['small print on the page', C.footer, C.page],
    ['the button label (white on violet)', '#FFFFFF', C.brand],
  ])('keeps a readable contrast: %s (WCAG AA, 4.5:1)', (_n, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

// The guard-rails that stand in for real mail clients: they cannot prove how Gmail or Outlook render a message, but they catch what is known to break there.
describe('every e-mail Humely sends — compatibility and safety rules', () => {
  const all = Object.entries(samples());
  it('covers the whole set (a new e-mail must be added to preview-samples.ts)', () => {
    expect(all.length).toBeGreaterThanOrEqual(22);
  });

  describe.each(all)('%s', (_name, mail) => {
    const { html, text, subject } = mail;
    it('has a subject on one line, and a non-empty plain-text version without markup', () => {
      expect(subject.length).toBeGreaterThan(0);
      expect(subject).not.toMatch(/[\r\n]/);
      expect(subject.length).toBeLessThanOrEqual(150);
      expect(text.trim().length).toBeGreaterThan(40);
      expect(text).not.toMatch(/<\/?[a-z][^>]*>/i);
      expect(text).not.toMatch(/&(amp|lt|gt|quot|#39);/);
    });
    it('stays under the size at which Gmail clips a message (102 KB)', () => {
      expect(Buffer.byteLength(html)).toBeLessThan(60_000);
    });
    it('is a complete, mobile-aware document with a hidden preheader and a title', () => {
      expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
      expect(html).toContain('<html lang="fr"');
      expect(html).toContain('name="viewport"');
      expect(html).toMatch(/<title>[^<]+<\/title>/);
      expect(html).toContain('display:none;max-height:0;overflow:hidden');
      expect(html).toContain('@media only screen and (max-width:620px)');
    });
    it('loads nothing from anywhere: no script, form, iframe, stylesheet, web font or remote image — the only image is embedded (cid:)', () => {
      expect(html).not.toMatch(/<(script|iframe|form|object|embed|link|video|audio)\b/i);
      expect(html).not.toMatch(/@import|@font-face|url\(/i);
      const sources = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/gi)].map((m) => m[1]);
      for (const src of sources) expect(src.startsWith('cid:')).toBe(true);
      for (const img of html.match(/<img\b[^>]*>/gi) ?? []) expect(img).toMatch(/\balt="[^"]+"/);
    });
    it('uses only what every client lays out: tables, inline styles, no flex, grid or absolute positioning, a 600px column', () => {
      expect(html).not.toMatch(/display:\s*(flex|grid)|position:\s*(absolute|fixed)|float:/i);
      expect(html).toContain('max-width:600px');
      expect(html).not.toMatch(/<table(?![^>]*role="presentation")/);
      for (const width of html.matchAll(/<table\b[^>]*\swidth="(\d+)"/g)) expect(Number(width[1])).toBeLessThanOrEqual(600);
    });
    it('links only to http(s) addresses, each printed in clear in the text version', () => {
      const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
      for (const href of hrefs) {
        expect(href).toMatch(/^https?:\/\/[^\s"'<>]+$/);
        expect(text).toContain(href);
      }
    });
    it('has a button that is also a bulletproof one for Outlook, and the same address printed under it (when the message asks for an action)', () => {
      if (!html.includes('class="btn"')) return; // a pure notification (password changed) has nothing to click
      expect(html).toContain('v:roundrect');
      const buttonHref = html.match(/<a class="btn" href="([^"]*)"/)![1];
      expect(html.split(buttonHref).length - 1).toBeGreaterThanOrEqual(4); // VML + link + printed address (href and label)
    });
    it('carries no tracking pixel and says so (the League recap alone may carry one, only when its sender chose it — and it then says that instead)', () => {
      expect(html).not.toMatch(/<img[^>]*(width|height)="1"/i);
      expect(html).toMatch(/Aucun suivi de lecture/);
    });
  });
});

describe('preview in the browser', () => {
  it('inlines the logo as a data URI, and leaves a message without the logo untouched', () => {
    const { withInlineLogoForPreview } = jest.requireActual('./humely-logo') as typeof import('./humely-logo');
    const html = '<img src="cid:humely-logo@humely" alt="Humely">';
    const out = withInlineLogoForPreview(html);
    expect(out).toMatch(/^<img src="data:image\/png;base64,[A-Za-z0-9+/=]+" alt="Humely">$/);
    expect(withInlineLogoForPreview('<p>x</p>')).toBe('<p>x</p>');
  });
});
