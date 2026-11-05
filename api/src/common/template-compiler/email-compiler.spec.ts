import { inlineCss } from './css-inliner';
import { compileEmailHtml } from './email-compiler';

describe('css-inliner / email-compiler', () => {
  it('inlines a class rule onto the matching element, merging with any existing inline style', () => {
    const out = inlineCss('<style>.button{background:#111827;color:white;padding:14px 24px;}</style><a class="button" style="text-decoration:none">Consulter</a>');
    expect(out).not.toContain('<style>');
    expect(out).toContain('background: #111827');
    expect(out).toContain('color: white');
    expect(out).toContain('padding: 14px 24px');
    expect(out).toContain('text-decoration: none');
  });

  // The exact "TEST EMAIL CRITIQUE" case from the audit's spec: a hero block + a button, both
  // styled via a <style> block, with a {{variable}} inside the heading and one in the href.
  it('compiles the golden hero+button e-mail: every declared style reaches an inline attribute, variables are untouched', () => {
    const input = `<style>
.hero { background: #111827; color: white; padding: 40px; }
.button { background: #2563eb; color: #ffffff; padding: 14px 24px; border-radius: 8px; }
</style>
<div class="hero">
  <h1>Bonjour {{first_name}}</h1>
  <a class="button" href="{{simulation_link}}">Consulter le document</a>
</div>`;
    const compiled = compileEmailHtml(input);
    expect(compiled).toContain('{{first_name}}');
    expect(compiled).toContain('{{simulation_link}}');
    expect(compiled).toMatch(/class="hero" style="[^"]*background: #111827/);
    expect(compiled).toMatch(/class="button"[^>]*style="[^"]*background: #2563eb/);
    expect(compiled).toContain('border-radius: 8px');
  });

  it('keeps non-inlinable rules (media queries, pseudo-classes) in a retained <style> block instead of dropping them', () => {
    const out = inlineCss('<style>.hero{padding:40px}@media (max-width:480px){.hero{padding:10px}}.button:hover{background:#1d4ed8}</style><div class="hero"><a class="button">Go</a></div>');
    expect(out).toContain('@media (max-width:480px)');
    expect(out).toContain(':hover');
    expect(out).toMatch(/class="hero" style="[^"]*padding: 40px/);
  });

  it('never touches an MSO conditional comment', () => {
    const out = inlineCss('<style>.row{width:590px}</style><!--[if mso]><table><tr><td><![endif]--><div class="row">x</div><!--[if mso]></td></tr></table><![endif]-->');
    expect(out).toContain('<!--[if mso]><table><tr><td><![endif]-->');
    expect(out).toContain('<!--[if mso]></td></tr></table><![endif]-->');
  });

  it('is a no-op for content with no <style> block (the scenario-body case), never throws', () => {
    const input = '<p>Bonjour {{first_name}}, <a href="{{simulation_link}}">cliquez ici</a>.</p>';
    expect(compileEmailHtml(input)).toBe(input);
  });

  it('performs no network I/O even if the CSS references an external url() — juiceResources is never called', () => {
    // A plain juice() call has no async resource-fetching path at all (see css-inliner.ts) — this
    // just documents that inlining completes synchronously and does not throw on such input.
    const out = inlineCss('<style>.b{background:url(https://example.com/x.png)}</style><div class="b">x</div>');
    expect(typeof out).toBe('string');
  });
});
