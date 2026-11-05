import { describe, expect, it } from 'vitest';
// The API's sanitiser, tested here: Jest (api) cannot load sanitize-html's ESM dependencies, Vitest can — same as the parity tests.
import { sanitizeArticleHtml } from '../../../api/src/knowledge-base/article-html';
import { HELP_ARTICLES } from '../../../api/src/knowledge-base/help-center/content';

describe('sanitizeArticleHtml (documentation, not phishing templates)', () => {
  it('removes forms and their fields — a fake login can never be slipped into an article', () => {
    const out = sanitizeArticleHtml('<p>Reconnectez-vous :</p><form action="https://evil.example"><input name="password" type="password"><button>OK</button></form>');
    expect(out).not.toMatch(/<form|<input|<button|evil\.example/);
  });
  it('removes images (remote tracking pixels included), scripts, iframes and styles', () => {
    const out = sanitizeArticleHtml('<img src="https://tracker.example/p.gif"><script>alert(1)</script><iframe src="https://x.example"></iframe><style>p{}</style><p style="color:red" class="x" onclick="alert(1)">Texte</p>');
    expect(out).toBe('<p>Texte</p>');
  });
  it('refuses dangerous link schemes and protocol-relative links', () => {
    expect(sanitizeArticleHtml('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeArticleHtml('<a href="//evil.example">x</a>')).toBe('<a>x</a>');
    expect(sanitizeArticleHtml('<a href="data:text/html,x">x</a>')).toBe('<a>x</a>');
  });
  it('opens external links in a new tab safely, and leaves internal links alone', () => {
    expect(sanitizeArticleHtml('<a href="https://learn.microsoft.com/x" target="_self">guide</a>')).toBe('<a href="https://learn.microsoft.com/x" target="_blank" rel="noopener noreferrer">guide</a>');
    expect(sanitizeArticleHtml('<a href="/help/securiser-compte" target="_blank" rel="opener">aide</a>')).toBe('<a href="/help/securiser-compte">aide</a>');
  });
  it('keeps the formatting documentation needs, and turns a stray <h1> into a section heading', () => {
    const html = '<h2>Étapes</h2><ol><li><strong>Ouvrez</strong> la page</li></ol><blockquote>Astuce</blockquote><p>Le 1<sup>er</sup> du mois, <code>spf=pass</code>.</p>';
    expect(sanitizeArticleHtml(html)).toBe(html);
    expect(sanitizeArticleHtml('<h1>Titre</h1>')).toBe('<h2>Titre</h2>');
  });
  it('leaves every repository help article intact, apart from the new-tab attributes of its external links', () => {
    for (const a of HELP_ARTICLES) {
      const out = sanitizeArticleHtml(a.body).replace(/ target="_blank" rel="noopener noreferrer"/g, '');
      expect(out.replace(/&amp;/g, '&')).toBe(a.body.replace(/&amp;/g, '&'));
    }
  });
});
