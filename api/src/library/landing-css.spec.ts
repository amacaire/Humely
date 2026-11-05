import { wrapLandingDocument } from './landing-css';

describe('wrapLandingDocument', () => {
  it('always injects an html,body margin/min-height reset for a body fragment, regardless of .hx-page', () => {
    const html = wrapLandingDocument({ title: 'Aperçu', body: '<div>contenu</div>' });
    expect(html).toContain('html,body{margin:0;padding:0;min-height:100%}');
  });

  it('still injects the full .hx-page stylesheet when the body uses it, alongside the base reset', () => {
    const html = wrapLandingDocument({ title: 'Aperçu', body: '<div class="hx-page">contenu</div>' });
    expect(html).toContain('html,body{margin:0;padding:0;min-height:100%}');
    expect(html).toContain('.hx-page{');
  });

  it('serves a body that already starts with <html as-is, untouched by the base reset', () => {
    const fullDoc = '<!doctype html><html><head><title>x</title></head><body>already a document</body></html>';
    expect(wrapLandingDocument({ title: 'Aperçu', body: fullDoc })).toBe(fullDoc);
  });

  it('still inserts the footer before </body> on an already-complete document', () => {
    const fullDoc = '<html><body>contenu</body></html>';
    const html = wrapLandingDocument({ title: 'Aperçu', body: fullDoc, footer: '<p>pied de page</p>' });
    expect(html).toBe('<html><body>contenu<p>pied de page</p></body></html>');
  });
});
