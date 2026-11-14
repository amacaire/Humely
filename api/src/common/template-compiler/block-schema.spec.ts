import { validateBlockDocument } from './block-schema';

const heading = { id: 'h1', type: 'HEADING', props: { text: 'Bonjour {{first_name}}', level: 2, align: 'center', color: '#111827', fontSize: 24 } };
const button = { id: 'b1', type: 'BUTTON', props: { text: 'Consulter', href: '{{simulation_link}}', align: 'center', backgroundColor: '#2563eb', textColor: '#ffffff', borderRadius: 8 } };

describe('validateBlockDocument', () => {
  it('accepts a well-formed document with a variable-carrying heading and button', () => {
    const doc = validateBlockDocument({ version: 1, blocks: [heading, button] });
    expect(doc.blocks).toHaveLength(2);
    expect((doc.blocks[0] as typeof heading).props.text).toBe('Bonjour {{first_name}}');
  });

  it('fills in default design tokens when omitted', () => {
    const doc = validateBlockDocument({ version: 1, blocks: [heading] });
    expect(doc.designTokens.primaryColor).toBeTruthy();
    expect(doc.designTokens.backgroundColor).toBeTruthy();
  });

  it('accepts a valid 2-column COLUMNS block', () => {
    const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[heading], [button]], gap: 16 } };
    const doc = validateBlockDocument({ version: 1, blocks: [columns] });
    expect(doc.blocks).toHaveLength(1);
  });

  it('accepts an empty block list (a blank canvas is a valid document) but still rejects a block list that is not a list', () => {
    expect(validateBlockDocument({ version: 1, blocks: [] }).blocks).toEqual([]);
    expect(() => validateBlockDocument({ version: 1, blocks: 'x' })).toThrow();
    expect(() => validateBlockDocument({ version: 1 })).toThrow();
  });

  it('rejects an unsupported version', () => {
    expect(() => validateBlockDocument({ version: 2, blocks: [heading] })).toThrow();
  });

  it('rejects an unknown block type', () => {
    expect(() => validateBlockDocument({ version: 1, blocks: [{ id: 'x', type: 'SCRIPT', props: {} }] })).toThrow();
  });

  it('rejects a COLUMNS block nested inside another COLUMNS block', () => {
    const inner = { id: 'inner', type: 'COLUMNS', props: { columns: [[heading], [button]], gap: 8 } };
    const outer = { id: 'outer', type: 'COLUMNS', props: { columns: [[inner], [button]], gap: 8 } };
    expect(() => validateBlockDocument({ version: 1, blocks: [outer] })).toThrow();
  });

  it('rejects a javascript: URL on a button href', () => {
    const evil = { ...button, props: { ...button.props, href: 'javascript:alert(1)' } };
    expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
  });

  it('rejects a data: URL on an image src whose content does not actually match its declared format', () => {
    const img = { id: 'i1', type: 'IMAGE', props: { src: 'data:image/png;base64,AAAA', alt: 'x', width: 200, align: 'center' } };
    expect(() => validateBlockDocument({ version: 1, blocks: [img] })).toThrow();
  });

  it('accepts a genuinely valid small image data: URL on an image src (an uploaded logo)', () => {
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const img = { id: 'i1', type: 'IMAGE', props: { src: png1x1, alt: 'Logo', width: 140, align: 'center' } };
    const doc = validateBlockDocument({ version: 1, blocks: [img] });
    expect((doc.blocks[0] as typeof img).props.src).toBe(png1x1);
  });

  it('accepts an https:// image URL and a {{variable}} button href', () => {
    const img = { id: 'i1', type: 'IMAGE', props: { src: 'https://example.com/x.png', alt: 'x', width: 200, align: 'center' } };
    const doc = validateBlockDocument({ version: 1, blocks: [img, button] });
    expect(doc.blocks).toHaveLength(2);
  });

  it('rejects a CSS injection attempt via the color field', () => {
    const evil = { ...heading, props: { ...heading.props, color: 'red; background:url(javascript:alert(1))' } };
    expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
  });

  it('rejects an out-of-range fontSize', () => {
    const evil = { ...heading, props: { ...heading.props, fontSize: 999 } };
    expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
  });

  it('rejects more than the maximum number of top-level blocks', () => {
    const many = Array.from({ length: 61 }, (_, i) => ({ ...heading, id: `h${i}` }));
    expect(() => validateBlockDocument({ version: 1, blocks: many })).toThrow();
  });

  it('rejects a single-column COLUMNS block (needs at least 2)', () => {
    const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[heading]], gap: 8 } };
    expect(() => validateBlockDocument({ version: 1, blocks: [columns] })).toThrow();
  });

  describe('container (background + padding per block)', () => {
    it('accepts a valid container and keeps its values', () => {
      const boxed = { ...heading, container: { backgroundColor: '#0f172a', paddingTop: 40, paddingBottom: 40, paddingX: 20 } };
      const doc = validateBlockDocument({ version: 1, blocks: [boxed] });
      expect(doc.blocks[0].container).toEqual({ backgroundColor: '#0f172a', paddingTop: 40, paddingBottom: 40, paddingX: 20 });
    });

    it('defaults to a transparent container when omitted entirely (backward compatible with documents saved before this field existed)', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading] });
      expect(doc.blocks[0].container.backgroundColor).toBeNull();
    });

    it('falls back to null rather than throwing on an invalid container background color', () => {
      const boxed = { ...heading, container: { backgroundColor: 'not-a-color; expression(alert(1))', paddingTop: 8, paddingBottom: 8, paddingX: 0 } };
      const doc = validateBlockDocument({ version: 1, blocks: [boxed] });
      expect(doc.blocks[0].container.backgroundColor).toBeNull();
    });

    it('clamps an out-of-range padding back to the default rather than accepting it', () => {
      const boxed = { ...heading, container: { backgroundColor: null, paddingTop: 99999, paddingBottom: 8, paddingX: 0 } };
      const doc = validateBlockDocument({ version: 1, blocks: [boxed] });
      expect(doc.blocks[0].container.paddingTop).toBe(8);
    });
  });

  describe('column widths', () => {
    it('accepts an asymmetric 30/70 ratio', () => {
      const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[heading], [button]], widths: [30, 70], gap: 8 } };
      const doc = validateBlockDocument({ version: 1, blocks: [columns] });
      expect((doc.blocks[0] as { props: { widths: number[] } }).props.widths).toEqual([30, 70]);
    });

    it('tolerates a rounding-off sum (e.g. 33.3/33.3/33.3 = 99.9) without rejecting it', () => {
      const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[heading], [button], [heading]], widths: [33.3, 33.3, 33.3], gap: 8 } };
      const doc = validateBlockDocument({ version: 1, blocks: [columns] });
      expect((doc.blocks[0] as { props: { widths: number[] } }).props.widths).toEqual([33.3, 33.3, 33.3]);
    });

    it('falls back to an even split when the ratio is nonsensical (sums far from 100)', () => {
      const columns = { id: 'c1', type: 'COLUMNS', props: { columns: [[heading], [button]], widths: [10, 10], gap: 8 } };
      const doc = validateBlockDocument({ version: 1, blocks: [columns] });
      expect((doc.blocks[0] as { props: { widths: number[] } }).props.widths).toEqual([50, 50]);
    });
  });

  describe('SOCIAL block', () => {
    it('accepts a valid list of platform + https URL', () => {
      const social = { id: 's1', type: 'SOCIAL', props: { links: [{ platform: 'linkedin', url: 'https://linkedin.com/company/acme' }], align: 'center' } };
      const doc = validateBlockDocument({ version: 1, blocks: [social] });
      expect(doc.blocks).toHaveLength(1);
    });

    it('rejects an unknown platform', () => {
      const social = { id: 's1', type: 'SOCIAL', props: { links: [{ platform: 'myspace', url: 'https://example.com' }], align: 'center' } };
      expect(() => validateBlockDocument({ version: 1, blocks: [social] })).toThrow();
    });

    it('rejects a javascript: URL on a social link', () => {
      const social = { id: 's1', type: 'SOCIAL', props: { links: [{ platform: 'website', url: 'javascript:alert(1)' }], align: 'center' } };
      expect(() => validateBlockDocument({ version: 1, blocks: [social] })).toThrow();
    });

    it('accepts an empty links list: the person removed every logo, the block renders nothing', () => {
      const social = { id: 's1', type: 'SOCIAL', props: { links: [], align: 'center' } };
      expect(validateBlockDocument({ version: 1, blocks: [social] }).blocks[0].type).toBe('SOCIAL');
    });
  });

  describe('CREDENTIALS block', () => {
    const credentials = { id: 'cr1', type: 'CREDENTIALS', props: { usernameLabel: 'Identifiant', usernamePlaceholder: 'nom@entreprise.fr', passwordLabel: 'Mot de passe', passwordPlaceholder: '••••••••', borderRadius: 8 } };

    it('accepts a well-formed credentials block', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [credentials] });
      expect(doc.blocks).toHaveLength(1);
      expect((doc.blocks[0] as typeof credentials).props.usernameLabel).toBe('Identifiant');
    });

    it('defaults borderRadius when omitted rather than rejecting the block', () => {
      const { borderRadius: _omitted, ...rest } = credentials.props;
      const doc = validateBlockDocument({ version: 1, blocks: [{ ...credentials, props: rest }] });
      expect((doc.blocks[0] as typeof credentials).props.borderRadius).toBe(8);
    });

    it('rejects an out-of-range borderRadius', () => {
      const evil = { ...credentials, props: { ...credentials.props, borderRadius: 999 } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });

    it('rejects a label exceeding the max length', () => {
      const evil = { ...credentials, props: { ...credentials.props, usernameLabel: 'x'.repeat(61) } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });
  });

  describe('OTP block', () => {
    const otp = { id: 'o1', type: 'OTP', props: { label: 'Code reçu par SMS', digits: 6, borderRadius: 8 } };

    it('accepts a well-formed OTP block', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [otp] });
      expect((doc.blocks[0] as typeof otp).props.digits).toBe(6);
    });

    it('falls back to 6 digits rather than rejecting an out-of-range value', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [{ ...otp, props: { ...otp.props, digits: 99 } }] });
      expect((doc.blocks[0] as typeof otp).props.digits).toBe(6);
    });
  });

  describe('ALERT block', () => {
    const alert = { id: 'a1', type: 'ALERT', props: { text: 'Connexion inhabituelle détectée.', variant: 'warning' } };

    it('accepts a well-formed alert block', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [alert] });
      expect((doc.blocks[0] as typeof alert).props.variant).toBe('warning');
    });

    it('rejects an unknown variant', () => {
      const evil = { ...alert, props: { ...alert.props, variant: 'critical' } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });
  });

  describe('DOCUMENT block', () => {
    const doc1 = { id: 'd1', type: 'DOCUMENT', props: { fileType: 'PDF', fileName: 'facture.pdf', fileMeta: '2.4 Mo', buttonText: 'Télécharger', buttonColor: '#2563eb', href: '{{link}}', borderRadius: 8 } };

    it('accepts a well-formed document block', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [doc1] });
      expect((doc.blocks[0] as typeof doc1).props.fileType).toBe('PDF');
    });

    it('rejects an unknown file type', () => {
      const evil = { ...doc1, props: { ...doc1.props, fileType: 'EXE' } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });

    it('rejects a javascript: URL on href', () => {
      const evil = { ...doc1, props: { ...doc1.props, href: 'javascript:alert(1)' } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });
  });

  describe('SSO block', () => {
    const sso = { id: 's1', type: 'SSO', props: { providers: ['google', 'apple'], href: '{{link}}', borderRadius: 8 } };

    it('accepts a well-formed SSO block', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [sso] });
      expect((doc.blocks[0] as typeof sso).props.providers).toEqual(['google', 'apple']);
    });

    it('rejects an unknown provider', () => {
      const evil = { ...sso, props: { ...sso.props, providers: ['facebook'] } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });

    it('rejects an empty provider list', () => {
      const evil = { ...sso, props: { ...sso.props, providers: [] } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });

    it('rejects a javascript: URL on href', () => {
      const evil = { ...sso, props: { ...sso.props, href: 'javascript:alert(1)' } };
      expect(() => validateBlockDocument({ version: 1, blocks: [evil] })).toThrow();
    });
  });

  describe('design tokens: contentWidth', () => {
    it('accepts a value inside the 400-800px range', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { contentWidth: 480 } });
      expect(doc.designTokens.contentWidth).toBe(480);
    });

    it('falls back to the default when out of range', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { contentWidth: 2000 } });
      expect(doc.designTokens.contentWidth).toBe(600);
    });
  });

  describe('design tokens: backgroundImage / cardBackgroundColor', () => {
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

    it('accepts a well-formed small PNG data URL', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { backgroundImage: png1x1 } });
      expect(doc.designTokens.backgroundImage).toBe(png1x1);
    });

    it('defaults to null when omitted', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading] });
      expect(doc.designTokens.backgroundImage).toBeNull();
    });

    it('rejects an external https:// URL (never a Humely-controlled source)', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { backgroundImage: 'https://evil.example/track.png' } });
      expect(doc.designTokens.backgroundImage).toBeNull();
    });

    it('rejects an oversized or malformed data URL rather than throwing', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { backgroundImage: 'data:image/png;base64,not-really-a-png' } });
      expect(doc.designTokens.backgroundImage).toBeNull();
    });

    it('accepts a valid cardBackgroundColor', () => {
      const doc = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { cardBackgroundColor: '#ffffff' } });
      expect(doc.designTokens.cardBackgroundColor).toBe('#ffffff');
    });

    it('defaults cardBackgroundColor to null (no card look) when omitted or invalid', () => {
      const omitted = validateBlockDocument({ version: 1, blocks: [heading] });
      expect(omitted.designTokens.cardBackgroundColor).toBeNull();
      const invalid = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { cardBackgroundColor: 'not-a-color; expression(alert(1))' } });
      expect(invalid.designTokens.cardBackgroundColor).toBeNull();
    });

    it('accepts "center" for verticalAlign, defaults to "top" when omitted or invalid', () => {
      const centered = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { verticalAlign: 'center' } });
      expect(centered.designTokens.verticalAlign).toBe('center');
      const omitted = validateBlockDocument({ version: 1, blocks: [heading] });
      expect(omitted.designTokens.verticalAlign).toBe('top');
      const invalid = validateBlockDocument({ version: 1, blocks: [heading], designTokens: { verticalAlign: 'bottom' } });
      expect(invalid.designTokens.verticalAlign).toBe('top');
    });
  });
});
