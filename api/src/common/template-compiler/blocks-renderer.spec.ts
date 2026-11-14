import { validateBlockDocument } from './block-schema';
import { renderBlocksToEmailHtml, renderBlocksToLandingHtml } from './blocks-renderer';

const heading = { id: 'h1', type: 'HEADING', props: { text: 'Bonjour {{first_name}}', level: 2, align: 'center', color: '#111827', fontSize: 24 } };
const button = { id: 'b1', type: 'BUTTON', props: { text: 'Consulter', href: '{{simulation_link}}', align: 'center', backgroundColor: '#2563eb', textColor: '#ffffff', borderRadius: 8 } };
const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[heading], [button]], gap: 16 } };

describe('renderBlocksToEmailHtml', () => {
  it('produces table-based markup, preserves variables, and never uses flex/grid', () => {
    const doc = validateBlockDocument({ version: 1, blocks: [heading, button] });
    const html = renderBlocksToEmailHtml(doc);
    expect(html).toContain('<table');
    expect(html).toContain('{{first_name}}');
    expect(html).toContain('{{simulation_link}}');
    expect(html).not.toMatch(/display:\s*flex/);
    expect(html).not.toMatch(/display:\s*grid/);
  });

  it('HTML-escapes block text so it cannot break out of the markup', () => {
    const evil = { ...heading, props: { ...heading.props, text: '<img src=x onerror=alert(1)>' } };
    const doc = validateBlockDocument({ version: 1, blocks: [evil] });
    const html = renderBlocksToEmailHtml(doc);
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;img');
  });

  it('renders a COLUMNS block as a nested table with a <td> per column', () => {
    const doc = validateBlockDocument({ version: 1, blocks: [columns] });
    const html = renderBlocksToEmailHtml(doc);
    expect((html.match(/<td/g) ?? []).length).toBeGreaterThanOrEqual(3); // outer + 2 columns
  });

  it('uses width/valign via CSS, with one exception: the content table also carries a width attribute, because Outlook ignores max-width', () => {
    const doc = validateBlockDocument({ version: 1, blocks: [columns] });
    const html = renderBlocksToEmailHtml(doc);
    expect(html).not.toMatch(/<td[^>]*\svalign=/);
    const widthTables = html.match(/<table[^>]*\swidth="[^"]*"/g) ?? [];
    expect(widthTables).toHaveLength(1);
    expect(widthTables[0]).toContain(`width="${doc.designTokens.contentWidth}"`);
  });
});

describe('renderBlocksToLandingHtml', () => {
  it('produces div/flex-based markup, preserves variables', () => {
    const doc = validateBlockDocument({ version: 1, blocks: [heading, button, columns] });
    const html = renderBlocksToLandingHtml(doc);
    expect(html).toContain('<div');
    expect(html).not.toContain('<table');
    expect(html).toContain('display:flex');
    expect(html).toContain('{{first_name}}');
    expect(html).toContain('{{simulation_link}}');
  });

  it('HTML-escapes block text', () => {
    const evil = { ...heading, props: { ...heading.props, text: '<script>alert(1)</script>' } };
    const doc = validateBlockDocument({ version: 1, blocks: [evil] });
    const html = renderBlocksToLandingHtml(doc);
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});

describe('container styling (background + padding per block)', () => {
  const boxed = { ...heading, container: { backgroundColor: '#0f172a', paddingTop: 40, paddingBottom: 40, paddingX: 20 } };

  it('applies a block-level background color and padding in e-mail (a colored hero band)', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [boxed] }));
    expect(html).toContain('background-color:#0f172a');
    expect(html).toContain('padding:40px 20px 40px');
  });

  it('applies the same container styling in landing', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [boxed] }));
    expect(html).toContain('background-color:#0f172a');
    expect(html).toContain('padding:40px 20px 40px');
  });

  it('defaults to a transparent, lightly-padded container when omitted (old documents / freshly created blocks)', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [heading] }));
    expect(html).not.toMatch(/background-color:#0f172a/);
  });
});

describe('column width ratios', () => {
  const asymmetric = { id: 'c2', type: 'COLUMNS', props: { columns: [[heading], [button]], widths: [30, 70], gap: 12 } };

  it('respects a configured 30/70 ratio in e-mail (not an even split)', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [asymmetric] }));
    expect(html).toContain('width:30%');
    expect(html).toContain('width:70%');
  });

  it('respects the same ratio in landing through flex-grow over a zero basis', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [asymmetric] }));
    // A percentage basis plus a gap adds up to more than the row and wraps the second column onto its own line on a wide
    // screen; a zero basis shares what is left after the gap, in the configured ratio.
    expect(html).toContain('flex:30 1 0%');
    expect(html).toContain('flex:70 1 0%');
    expect(html).not.toMatch(/flex:1 1 \d+%/);
  });

  it('falls back to an even split when widths are missing, wrong count, or absurd', () => {
    const noWidths = { id: 'c3', type: 'COLUMNS', props: { columns: [[heading], [button], [heading]], gap: 12 } };
    const doc = validateBlockDocument({ version: 1, blocks: [noWidths] });
    expect((doc.blocks[0] as { props: { widths: number[] } }).props.widths).toEqual([33.33, 33.33, 33.33]);
  });
});

describe('e-mail responsive column stacking', () => {
  it('emits a single shared media query only when a COLUMNS block is present', () => {
    const withColumns = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [columns] }));
    expect(withColumns).toContain('@media (max-width:480px)');
    expect(withColumns).toContain('!important');
    const withoutColumns = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [heading] }));
    expect(withoutColumns).not.toContain('@media');
  });

  it('every column cell carries the class the media query targets', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [columns] }));
    expect((html.match(/class="hml-col"/g) ?? []).length).toBe(2);
  });
});

describe('SOCIAL block', () => {
  const social = { id: 's1', type: 'SOCIAL', props: { links: [{ platform: 'linkedin', url: 'https://linkedin.com/company/acme' }, { platform: 'website', url: 'https://acme.example' }], align: 'center' } };

  it('renders one link per platform, in both e-mail and landing', () => {
    const emailHtml = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [social] }));
    const landingHtml = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [social] }));
    for (const html of [emailHtml, landingHtml]) {
      expect(html).toContain('https://linkedin.com/company/acme');
      expect(html).toContain('https://acme.example');
      expect(html).toContain('LinkedIn');
    }
  });
});

describe('button: full width, weight, custom padding', () => {
  const wideButton = { ...button, props: { ...button.props, fullWidth: true, bold: false, paddingY: 20, paddingX: 40 } };

  it('renders a full-width, non-bold button with custom padding in e-mail', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [wideButton] }));
    expect(html).toContain('display:block');
    expect(html).toContain('font-weight:normal');
    expect(html).toContain('padding:20px 40px');
  });
});

describe('text formatting (bold/italic/underline)', () => {
  const formatted = { ...heading, props: { ...heading.props, bold: true, italic: true, underline: true } };

  it('applies all three as independent inline style declarations', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [formatted] }));
    expect(html).toContain('font-weight:bold');
    expect(html).toContain('font-style:italic');
    expect(html).toContain('text-decoration:underline');
  });
});

describe('CREDENTIALS block', () => {
  const credentials = { id: 'cr1', type: 'CREDENTIALS', props: { usernameLabel: 'Identifiant', usernamePlaceholder: 'nom@entreprise.fr', passwordLabel: 'Mot de passe', passwordPlaceholder: '••••••••', borderRadius: 8 } };

  it('renders a text input and a password input, both nameless, in landing', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [credentials] }));
    expect(html).toContain('type="text"');
    expect(html).toContain('type="password"');
    expect(html).not.toMatch(/\sname=/);
    expect(html).toContain('Identifiant');
    expect(html).toContain('Mot de passe');
  });

  it('renders the same two fields, table-wrapped, in e-mail', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [credentials] }));
    expect(html).toContain('type="text"');
    expect(html).toContain('type="password"');
    expect(html).toContain('<tr><td');
  });

  it('HTML-escapes label/placeholder text', () => {
    const evil = { ...credentials, props: { ...credentials.props, usernameLabel: '<img src=x onerror=alert(1)>' } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [evil] }));
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;img');
  });
});

describe('OTP block', () => {
  const otp = { id: 'o1', type: 'OTP', props: { label: 'Code reçu par SMS', digits: 6, borderRadius: 8 } };

  it('renders one nameless input per digit in landing', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [otp] }));
    expect((html.match(/maxlength="1"/g) ?? []).length).toBe(6);
    expect(html).not.toMatch(/\sname=/);
    expect(html).toContain('Code reçu par SMS');
  });

  it('renders the same digit count, table-wrapped, in e-mail', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [otp] }));
    expect((html.match(/maxlength="1"/g) ?? []).length).toBe(6);
  });

  it('respects a different digit count', () => {
    const fourDigits = { ...otp, props: { ...otp.props, digits: 4 } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [fourDigits] }));
    expect((html.match(/maxlength="1"/g) ?? []).length).toBe(4);
  });
});

describe('ALERT block', () => {
  const alert = { id: 'a1', type: 'ALERT', props: { text: 'Connexion inhabituelle détectée.', variant: 'warning' } };

  it('renders the variant emoji and message in landing', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [alert] }));
    expect(html).toContain('⚠️');
    expect(html).toContain('Connexion inhabituelle détectée.');
  });

  it('uses a different emoji/color per variant', () => {
    const danger = { ...alert, props: { ...alert.props, variant: 'danger' } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [danger] }));
    expect(html).toContain('🔒');
    expect(html).not.toContain('⚠️');
  });

  it('renders as a table in e-mail, never flex', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [alert] }));
    expect(html).toContain('<table');
    expect(html).not.toMatch(/display:\s*flex/);
  });

  it('HTML-escapes the message text', () => {
    const evil = { ...alert, props: { ...alert.props, text: '<script>alert(1)</script>' } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [evil] }));
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});

describe('DOCUMENT block', () => {
  const doc1 = { id: 'd1', type: 'DOCUMENT', props: { fileType: 'PDF', fileName: 'facture_2024.pdf', fileMeta: '2.4 Mo · Partagé par Marie Dupont', buttonText: 'Télécharger', buttonColor: '#2563eb', href: '{{link}}', borderRadius: 8 } };

  it('renders the file type badge, filename, meta and button in landing', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [doc1] }));
    expect(html).toContain('>PDF<');
    expect(html).toContain('facture_2024.pdf');
    expect(html).toContain('2.4 Mo · Partagé par Marie Dupont');
    expect(html).toContain('Télécharger');
    expect(html).toContain('{{link}}');
  });

  it('renders as nested tables in e-mail, never flex', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [doc1] }));
    expect(html).toContain('<table');
    expect(html).not.toMatch(/display:\s*flex/);
  });

  it('uses a different badge color per file type', () => {
    const xls = { ...doc1, props: { ...doc1.props, fileType: 'XLS' } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [xls] }));
    expect(html).toContain('background-color:#16a34a');
  });

  it('HTML-escapes the filename', () => {
    const evil = { ...doc1, props: { ...doc1.props, fileName: '<img src=x onerror=alert(1)>' } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [evil] }));
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
  });
});

describe('SSO block', () => {
  const sso = { id: 's1', type: 'SSO', props: { providers: ['google', 'apple', 'microsoft'], href: '{{link}}', borderRadius: 8 } };

  it('renders one link per provider, in the configured order, in landing', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [sso] }));
    expect((html.match(/Continuer avec/g) ?? []).length).toBe(3);
    expect(html.indexOf('Google')).toBeLessThan(html.indexOf('Apple'));
    expect(html.indexOf('Apple')).toBeLessThan(html.indexOf('Microsoft'));
    expect(html).toContain('{{link}}');
  });

  it('renders the same providers, table-wrapped, in e-mail', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [sso] }));
    expect((html.match(/Continuer avec/g) ?? []).length).toBe(3);
    expect(html).toContain('<table');
  });

  it('respects a single-provider configuration', () => {
    const single = { ...sso, props: { ...sso.props, providers: ['google'] } };
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [single] }));
    expect((html.match(/Continuer avec/g) ?? []).length).toBe(1);
    expect(html).toContain('Google');
  });

  it('references the real re-hosted provider logo, not a letter badge', () => {
    const html = renderBlocksToLandingHtml(validateBlockDocument({ version: 1, blocks: [sso] }));
    expect(html).toContain('/imported-templates/assets/sso-google-logo.png');
    expect(html).toContain('/imported-templates/assets/sso-apple-logo.png');
    expect(html).toContain('/imported-templates/assets/sso-microsoft-logo.png');
    expect(html).toContain('<img');
  });
});

describe('clickable image', () => {
  const linked = { id: 'i1', type: 'IMAGE', props: { src: 'https://example.com/logo.png', alt: 'Logo', width: 200, align: 'center', href: '{{link}}' } };

  it('wraps the image in an <a> when href is set', () => {
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [linked] }));
    expect(html).toMatch(/<a href="\{\{link\}\}"[^>]*><img/);
  });

  it('renders a bare <img> with no wrapping link when href is omitted', () => {
    const plain = { id: 'i2', type: 'IMAGE', props: { src: 'https://example.com/logo.png', alt: 'Logo', width: 200, align: 'center' } };
    const html = renderBlocksToEmailHtml(validateBlockDocument({ version: 1, blocks: [plain] }));
    expect(html).not.toContain('<a href');
    expect(html).toContain('<img');
  });
});

describe('page background and card background (design tokens)', () => {
  const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const withTokens = (designTokens: Record<string, unknown>) => validateBlockDocument({ version: 1, blocks: [heading], designTokens });

  it('applies backgroundImage as a CSS background-image in landing, behind the solid backgroundColor', () => {
    const html = renderBlocksToLandingHtml(withTokens({ backgroundColor: '#1e293b', backgroundImage: png1x1 }));
    expect(html).toContain('background-color:#1e293b');
    expect(html).toContain(`background-image:url(${png1x1})`);
    expect(html).toContain('background-size:cover');
  });

  it('never applies backgroundImage in e-mail, even when set', () => {
    const html = renderBlocksToEmailHtml(withTokens({ backgroundImage: png1x1 }));
    expect(html).not.toContain('background-image');
  });

  it('applies cardBackgroundColor with padding/rounding in landing', () => {
    const html = renderBlocksToLandingHtml(withTokens({ cardBackgroundColor: '#ffffff' }));
    expect(html).toContain('background-color:#ffffff;border-radius:12px;padding:32px');
  });

  it('applies cardBackgroundColor with padding/rounding in e-mail too (solid color only, well-supported everywhere)', () => {
    const html = renderBlocksToEmailHtml(withTokens({ cardBackgroundColor: '#ffffff' }));
    expect(html).toContain('background-color:#ffffff;border-radius:12px;padding:32px');
  });

  it('sets min-height:100vh on the landing page wrapper so a short page still fills the full viewport', () => {
    const html = renderBlocksToLandingHtml(withTokens({ backgroundColor: '#ececec' }));
    expect(html).toContain('min-height:100vh');
  });

  it('stays plain block flow (margin:0 auto, no flex) when verticalAlign is "top" (the default)', () => {
    const html = renderBlocksToLandingHtml(withTokens({ verticalAlign: 'top' }));
    expect(html).toContain('margin:0 auto');
    expect(html).not.toContain('display:flex');
  });

  it('centers the content column both ways via flex when verticalAlign is "center"', () => {
    const html = renderBlocksToLandingHtml(withTokens({ verticalAlign: 'center' }));
    expect(html).toContain('display:flex;align-items:center;justify-content:center');
    expect(html).not.toContain('margin:0 auto');
  });

  it('adds no card styling at all when cardBackgroundColor is unset, in either renderer', () => {
    const landing = renderBlocksToLandingHtml(withTokens({}));
    const email = renderBlocksToEmailHtml(withTokens({}));
    expect(landing).not.toContain('border-radius:12px');
    expect(email).not.toContain('border-radius:12px');
  });
});
