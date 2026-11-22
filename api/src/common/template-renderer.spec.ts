import { renderTemplate, renderCampaignEmailBody, SAMPLE_TEMPLATE_VARIABLES, formatCampaignDate, formatCampaignDateTime } from './template-renderer';

describe('renderTemplate — {{link}} (campaign destination)', () => {
  const clickUrl = 'https://app.humely.fr/t/abc123XYZ';

  it('replaces a single {{link}} occurrence with the campaign destination URL', () => {
    const html = '<a href="{{link}}" class="button">Consulter le document</a>';
    expect(renderTemplate(html, { link: clickUrl })).toBe(`<a href="${clickUrl}" class="button">Consulter le document</a>`);
  });

  it('replaces every {{link}} occurrence when the template uses it more than once', () => {
    const html = '<a href="{{link}}">Haut</a>...<a href="{{link}}">Bas</a>';
    const rendered = renderTemplate(html, { link: clickUrl });
    expect(rendered.match(new RegExp(clickUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'))).toHaveLength(2);
    expect(rendered).not.toContain('{{link}}');
  });

  it('leaves a hard-coded static URL completely untouched — only the literal {{link}} token is substituted', () => {
    const html = '<a href="https://example.com/document">Consulter le document</a>';
    expect(renderTemplate(html, { link: clickUrl })).toBe(html);
  });

  it('a template mixing a static link and {{link}} only rewrites the placeholder', () => {
    const html = '<a href="https://example.com/document">Lien statique</a><a href="{{link}}">Lien dynamique</a>';
    const rendered = renderTemplate(html, { link: clickUrl });
    expect(rendered).toContain('href="https://example.com/document"');
    expect(rendered).toContain(`href="${clickUrl}"`);
  });

  it('other variables keep working exactly as before, alongside {{link}}', () => {
    const html = 'Bonjour {{first_name}} {{last_name}}, <a href="{{link}}">Voir</a> — {{company_name}}, {{campaign_name}}, {{campaign_date}}';
    const rendered = renderTemplate(html, {
      first_name: 'Jean', last_name: 'Dupont', company_name: 'Acme', campaign_name: 'Campagne Q3', campaign_date: '12 septembre 2026', link: clickUrl,
    });
    expect(rendered).toBe(`Bonjour Jean Dupont, <a href="${clickUrl}">Voir</a> — Acme, Campagne Q3, 12 septembre 2026`);
  });

  it('a URL with query parameters (?foo=bar&baz=1) survives rendering, HTML-escaped for its attribute context', () => {
    const withParams = 'https://app.humely.fr/t/abc123?utm_source=email&utm_campaign=q3';
    const html = '<a href="{{link}}">Consulter</a>';
    const rendered = renderTemplate(html, { link: withParams });
    // & must become &amp; to stay valid *inside an HTML attribute* — a browser decodes it back to "&" when
    // it parses the href, so the link itself is unaffected; this is correct HTML, not corruption.
    expect(rendered).toContain('href="https://app.humely.fr/t/abc123?utm_source=email&amp;utm_campaign=q3"');
  });

  it('{{link}} left unresolved (no campaign destination known) degrades gracefully instead of throwing', () => {
    const html = '<a href="{{link}}">Consulter</a>';
    expect(() => renderTemplate(html, {})).not.toThrow();
    expect(renderTemplate(html, {})).toBe(html);
  });

  it('the sample variables used for previews include a representative link value', () => {
    expect(SAMPLE_TEMPLATE_VARIABLES.link).toMatch(/^https?:\/\//);
    expect(renderTemplate('<a href="{{link}}">Voir</a>', SAMPLE_TEMPLATE_VARIABLES)).toContain(SAMPLE_TEMPLATE_VARIABLES.link);
  });

  it('formatCampaignDate renders a long French date (sanity check for the sibling helper)', () => {
    expect(formatCampaignDate(new Date('2026-09-12'))).toMatch(/2026/);
  });
});

describe('renderTemplate — {{date}} (today, always, regardless of the caller)', () => {
  it('replaces {{date}} with the current date even when the caller passes no variables at all', () => {
    expect(renderTemplate('Le {{date}}, ceci est un test.', {})).toBe(`Le ${formatCampaignDate()}, ceci est un test.`);
  });

  it('a caller cannot override {{date}} by passing one — it is always computed here, never taken from input', () => {
    // TemplateVariables has no `date` field, so this exercises what happens if a stray one sneaks in anyway
    // (e.g. a template rendered with a loosely-typed variables object upstream).
    const rendered = renderTemplate('{{date}}', { ...SAMPLE_TEMPLATE_VARIABLES, date: '1 janvier 1970' } as never);
    expect(rendered).toBe(formatCampaignDate());
  });

  it('coexists with every other variable, including the campaign-specific {{campaign_date}}', () => {
    const html = 'Envoyé le {{date}} pour la campagne du {{campaign_date}}, {{first_name}}.';
    const rendered = renderTemplate(html, { first_name: 'Jean', campaign_date: '12 septembre 2026' });
    expect(rendered).toBe(`Envoyé le ${formatCampaignDate()} pour la campagne du 12 septembre 2026, Jean.`);
  });
});

describe('renderTemplate — {{date_time}} (same as {{date}}, plus the exact hour)', () => {
  it('replaces {{date_time}} with the current date and time even when the caller passes no variables at all', () => {
    expect(renderTemplate('Reçu le {{date_time}}.', {})).toBe(`Reçu le ${formatCampaignDateTime()}.`);
  });

  it('cannot be overridden by a stray `date_time` key on the input, same guarantee as {{date}}', () => {
    const rendered = renderTemplate('{{date_time}}', { ...SAMPLE_TEMPLATE_VARIABLES, date_time: '1 janvier 1970 à 00:00' } as never);
    expect(rendered).toBe(formatCampaignDateTime());
  });

  it('includes the hour, unlike {{date}} which only has the day', () => {
    expect(formatCampaignDateTime()).not.toBe(formatCampaignDate());
    expect(formatCampaignDateTime()).toContain(formatCampaignDate());
    expect(formatCampaignDateTime()).toMatch(/\d{2}:\d{2}$/);
  });

  it('{{date}} and {{date_time}} can both appear in the same template', () => {
    const rendered = renderTemplate('Jour : {{date}} — horodatage complet : {{date_time}}', {});
    expect(rendered).toBe(`Jour : ${formatCampaignDate()} — horodatage complet : ${formatCampaignDateTime()}`);
  });
});

describe('renderCampaignEmailBody — the "always leaves a way to click" safety net', () => {
  const clickUrl = 'https://app.humely.fr/t/abc123XYZ';

  it('appends nothing extra when the author already used {{link}}', () => {
    const html = '<a href="{{link}}" class="button">Consulter le document</a>';
    const rendered = renderCampaignEmailBody(html, { link: clickUrl });
    expect(rendered).toBe(`<a href="${clickUrl}" class="button">Consulter le document</a>`);
    expect(rendered.match(/<a /g)).toHaveLength(1);
  });

  it('appends a visible, clickable CTA when the template never references {{link}} at all', () => {
    const html = '<p>Un document vous attend sur <a href="https://example.com/document">notre portail</a>.</p>';
    const rendered = renderCampaignEmailBody(html, { link: clickUrl });
    // The author's own static link is untouched...
    expect(rendered).toContain('href="https://example.com/document"');
    // ...and a second, dynamic one is appended so the recipient can still generate a click event.
    expect(rendered).toContain(`href="${clickUrl}"`);
  });

  it('adds nothing when no campaign destination is known at all (e.g. a non-send preview context)', () => {
    const html = '<p>Pas de lien ici.</p>';
    expect(renderCampaignEmailBody(html, {})).toBe(html);
  });

  it('still renders every other variable when falling back to the appended CTA', () => {
    const html = 'Bonjour {{first_name}}, aucun lien ici.';
    const rendered = renderCampaignEmailBody(html, { first_name: 'Jean', link: clickUrl });
    expect(rendered).toContain('Bonjour Jean, aucun lien ici.');
    expect(rendered).toContain(clickUrl);
  });
});

describe('renderTemplate — a variable can never turn a link into code', () => {
  const vars = (first_name: string) => ({ first_name, link: 'https://app.example/t/abc' });

  it('neutralises a javascript: value brought by a variable inside a URL attribute', () => {
    expect(renderTemplate('<a href="{{first_name}}">x</a>', vars('javascript:alert(1)'))).toBe('<a href="#">x</a>');
    expect(renderTemplate("<a href='{{first_name}}'>x</a>", vars(' JaVaScRiPt:alert(1)'))).toBe('<a href="#">x</a>');
    expect(renderTemplate('<img src="{{first_name}}">', vars('vbscript:msgbox'))).toBe('<img src="#">');
  });

  it('sees through what browsers ignore: tabs, line breaks, entities', () => {
    expect(renderTemplate('<a href="{{first_name}}">x</a>', vars('java\tscript:alert(1)'))).toBe('<a href="#">x</a>');
    expect(renderTemplate('<a href="java&#x09;script:{{first_name}}">x</a>', vars('alert(1)'))).toBe('<a href="#">x</a>');
    expect(renderTemplate('<a href="javascript&colon;{{first_name}}">x</a>', vars('1'))).toBe('<a href="#">x</a>');
    expect(renderTemplate('<a href="{{first_name}}">x</a>', vars('data:text/html,<script>1</script>'))).toBe('<a href="#">x</a>');
  });

  it('leaves ordinary links, mailto, and a small inline image alone — and the name in text is just text', () => {
    expect(renderTemplate('<a href="{{link}}">{{first_name}}</a>', vars('javascript:alert(1)'))).toBe('<a href="https://app.example/t/abc">javascript:alert(1)</a>');
    expect(renderTemplate('<a href="mailto:{{first_name}}@example.com">x</a>', vars('jean'))).toBe('<a href="mailto:jean@example.com">x</a>');
    expect(renderTemplate('<img src="data:image/png;base64,AAAA"> {{first_name}}', vars('Jean'))).toBe('<img src="data:image/png;base64,AAAA"> Jean');
    expect(renderTemplate('<img src="data:image/svg+xml;base64,PHN2Zz4="> {{first_name}}', vars('Jean'))).toBe('<img src="data:image/svg+xml;base64,PHN2Zz4="> Jean');
  });
});
