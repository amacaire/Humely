import { inlineToPlain, isAllowedLink, renderInlineHtml } from './inline-markup';

describe('inline markup', () => {
  it('turns the three constructs into markup and nothing else', () => {
    expect(renderInlineHtml('Bonjour **toi**, *vraiment*.')).toBe('Bonjour <strong>toi</strong>, <em>vraiment</em>.');
    expect(renderInlineHtml('[Voir](https://exemple.fr/a?x=1&y=2)', { linkColor: '#2563eb' })).toBe('<a href="https://exemple.fr/a?x=1&amp;y=2" target="_blank" style="color:#2563eb;text-decoration:underline">Voir</a>');
  });

  it('escapes everything first: typed HTML never becomes HTML', () => {
    expect(renderInlineHtml('<script>alert(1)</script> **<b>x</b>**')).toBe('&lt;script&gt;alert(1)&lt;/script&gt; <strong>&lt;b&gt;x&lt;/b&gt;</strong>');
    expect(renderInlineHtml('[a](https://x.fr" onmouseover="alert(1))')).not.toContain('onmouseover="');
  });

  it('only links to an allowed destination; anything else stays text', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://exemple.fr', '/relatif', 'ftp://x.fr']) {
      expect(renderInlineHtml(`[x](${bad})`)).not.toContain('<a ');
      expect(isAllowedLink(bad)).toBe(false);
    }
    for (const good of ['#', '{{link}}', 'https://exemple.fr', 'mailto:aide@exemple.fr']) expect(isAllowedLink(good)).toBe(true);
    expect(renderInlineHtml('[Ouvrir]({{link}})')).toContain('href="{{link}}"');
  });

  it('leaves variables and lone stars alone, and keeps line breaks', () => {
    expect(renderInlineHtml('Bonjour {{first_name}} {{last_name}}')).toBe('Bonjour {{first_name}} {{last_name}}');
    expect(renderInlineHtml('2 * 3 = 6')).toBe('2 * 3 = 6');
    expect(renderInlineHtml('a\nb')).toBe('a<br/>b');
  });

  it('writes the same markup as plain text', () => {
    expect(inlineToPlain('**Gras** et *italique* : [le site](https://exemple.fr) ou [écrire](mailto:a@b.fr)')).toBe('Gras et italique : le site (https://exemple.fr) ou écrire (a@b.fr)');
    expect(inlineToPlain('[ici](#)')).toBe('ici');
    expect(inlineToPlain('[x](javascript:alert(1))')).toBe('[x](javascript:alert(1))');
  });
});
