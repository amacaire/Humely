import { collectAssetIds, validateBlockDocument } from './block-schema';
import { renderBlocksToEmailHtml, renderBlocksToLandingHtml } from './blocks-renderer';

const ASSET = '0b5e8c1a-2d3f-4a5b-8c7d-9e0f1a2b3c4d';
const base = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };
const heading = (over: Record<string, unknown> = {}, container: Record<string, unknown> = {}) => ({ id: 'h1', type: 'HEADING', container: { ...base, ...container }, props: { text: 'Titre', level: 2, align: 'left', color: '#111827', fontSize: 24, bold: false, italic: false, underline: false, ...over } });
const doc = (blocks: unknown[], tokens: Record<string, unknown> = {}) => validateBlockDocument({ version: 1, blocks, designTokens: tokens });
// The sanitizer (sanitize-html, ESM) cannot be loaded by Jest — its effect on this output is checked by api/test/studio-smoke.mjs.
const landing = (d: ReturnType<typeof doc>, ctx = {}) => renderBlocksToLandingHtml(d, ctx);

describe('Studio block properties', () => {
  it('leaves a document that uses none of them byte-for-byte unchanged by validation', () => {
    const d = doc([heading()]);
    expect(d.blocks[0].container).toEqual(base);
    expect(d.designTokens.backgroundGradient).toBeUndefined();
    expect(d.designTokens.cardRadius).toBeUndefined();
  });

  it('keeps radius, shadow, border, max width and per-device visibility, and rejects nonsense', () => {
    const d = doc([heading({}, { radius: 16, shadow: 'md', borderColor: '#e5e7eb', borderWidth: 1, maxWidth: 360, hideOn: ['mobile'] })]);
    expect(d.blocks[0].container).toMatchObject({ radius: 16, shadow: 'md', borderWidth: 1, maxWidth: 360, hideOn: ['mobile'] });
    const bad = doc([heading({}, { radius: 999, shadow: 'huge', borderWidth: 99, maxWidth: 5, hideOn: ['mobile', 'tablet', 'desktop'] })]);
    // Hiding a block on every device would leave a block nobody can see: dropped, not stored.
    expect(bad.blocks[0].container).toEqual(base);
  });

  it('keeps line height and letter spacing in range only', () => {
    expect((doc([heading({ lineHeight: 1.8, letterSpacing: 1 })]).blocks[0] as { props: Record<string, unknown> }).props).toMatchObject({ lineHeight: 1.8, letterSpacing: 1 });
    const out = (doc([heading({ lineHeight: 9, letterSpacing: 99 })]).blocks[0] as { props: Record<string, unknown> }).props;
    expect(out.lineHeight).toBeUndefined();
    expect(out.letterSpacing).toBeUndefined();
  });

  it('validates the LINKS block with the same URL rule as a button', () => {
    const links = (href: string) => ({ id: 'l1', type: 'LINKS', container: base, props: { links: [{ label: 'Aide', href }], align: 'center', color: '#6b7280', fontSize: 12 } });
    expect(doc([links('https://exemple.fr/aide')]).blocks[0].type).toBe('LINKS');
    expect(() => doc([links('javascript:alert(1)')])).toThrow(/URL non autorisée/);
    expect(() => doc([links('/chemin/relatif')])).toThrow(/URL non autorisée/);
  });
});

describe('Studio assets', () => {
  it('accepts an asset reference as an image source and as the page background, and lists them for authorisation', () => {
    const image = { id: 'i1', type: 'IMAGE', container: base, props: { src: `asset:${ASSET}`, alt: 'Logo', width: 120, align: 'center', href: null, borderRadius: 0 } };
    const d = doc([image], { backgroundAssetId: '11111111-2222-4333-8444-555555555555' });
    expect(collectAssetIds(d).sort()).toEqual([ASSET, '11111111-2222-4333-8444-555555555555'].sort());
  });

  it('rejects a malformed reference', () => {
    const image = (src: string) => ({ id: 'i1', type: 'IMAGE', container: base, props: { src, alt: '', width: 100, align: 'center', href: null, borderRadius: 0 } });
    expect(() => doc([image('asset:not-a-uuid')])).toThrow();
  });

  it('resolves an asset to a root-relative URL for a landing page and to an absolute one for an e-mail', () => {
    const image = { id: 'i1', type: 'IMAGE', container: base, props: { src: `asset:${ASSET}`, alt: 'Logo', width: 120, align: 'center', href: null, borderRadius: 0 } };
    const d = doc([image]);
    expect(renderBlocksToLandingHtml(d)).toContain(`src="/studio-assets/${ASSET}"`);
    expect(renderBlocksToEmailHtml(d, { assetBase: 'https://api.humely.io/' })).toContain(`src="https://api.humely.io/studio-assets/${ASSET}"`);
  });

  it('puts an asset background on the page', () => {
    const d = doc([heading()], { backgroundAssetId: ASSET });
    expect(landing(d)).toContain(`background-image:url(/studio-assets/${ASSET})`);
    expect(landing(d, { assetBase: 'http://localhost:3001' })).toContain(`background-image:url(http://localhost:3001/studio-assets/${ASSET})`);
  });
});

describe('Studio landing rendering', () => {
  it('gives every block an addressable id and the classes of the devices it is hidden on', () => {
    const html = landing(doc([heading({}, { hideOn: ['mobile', 'tablet'] })]));
    expect(html).toContain('id="b-h1"');
    expect(html).toMatch(/class="hx-b hx-hide-t hx-hide-m"/);
    expect(html).toContain('@media (max-width:640px)');
  });

  it('never writes a client-chosen id verbatim into an attribute', () => {
    const d = doc([{ ...heading(), id: 'x" onmouseover="alert(1)' }]);
    const html = renderBlocksToLandingHtml(d);
    expect(html).not.toMatch(/onmouseover\s*=/);
    expect(html).toContain('id="b-xonmouseoveralert1"');
  });

  it('renders shadow, radius, border, letter spacing, gradient and the card shape', () => {
    const d = doc([heading({ letterSpacing: 1 }, { radius: 12, shadow: 'lg', borderColor: '#cbd5e1', borderWidth: 2 })], { backgroundGradient: { from: '#eef2ff', to: '#ffffff', angle: 135 }, cardBackgroundColor: '#ffffff', cardRadius: 20, cardShadow: 'md', cardPadding: 40 });
    const html = landing(d);
    expect(html).toContain('box-shadow:0 12px 40px 0 rgba(15,23,42,0.18)');
    expect(html).toContain('border-radius:12px');
    expect(html).toContain('border:2px solid #cbd5e1');
    expect(html).toContain('letter-spacing:1px');
    expect(html).toContain('linear-gradient(135deg,#eef2ff,#ffffff)');
    expect(html).toContain('border-radius:20px;padding:40px;box-shadow:0 4px 16px 0 rgba(15,23,42,0.12)');
  });

  it('renders styled, stackable columns', () => {
    const col = { id: 'c1', type: 'COLUMNS', container: base, props: { columns: [[heading()], [{ ...heading(), id: 'h2' }]], widths: [45, 55], gap: 0, columnStyles: [{ ...base, backgroundColor: '#2563eb', paddingX: 32 }, base], stackOn: 'tablet', valign: 'stretch' } };
    const html = landing(doc([col]));
    expect(html).toContain('hx-stack-t');
    expect(html).toContain('align-items:stretch');
    expect(html).toContain('flex:45 1 0%');
    expect(html).toContain('background-color:#2563eb');
  });

  it('writes no field name anywhere: what a recipient types can never be posted by name', () => {
    const creds = { id: 'k1', type: 'CREDENTIALS', container: base, props: { usernameLabel: 'Identifiant', usernamePlaceholder: 'a@b.fr', passwordLabel: 'Mot de passe', passwordPlaceholder: '••••', borderRadius: 8 } };
    expect(renderBlocksToLandingHtml(doc([creds]))).not.toMatch(/\bname\s*=/);
  });
});

describe('Studio e-mail rendering', () => {
  it('ignores what a mail client cannot be trusted with (hideOn, shadow) and keeps radius and border', () => {
    const html = renderBlocksToEmailHtml(doc([heading({}, { radius: 8, shadow: 'lg', borderColor: '#ddd', borderWidth: 1, hideOn: ['mobile'] })]));
    expect(html).toContain('border-radius:8px');
    expect(html).toContain('border:1px solid #ddd');
    expect(html).not.toContain('box-shadow');
    expect(html).not.toContain('hx-hide');
  });
});

describe('Studio document additions', () => {
  it('keeps a preheader (trimmed) and renders it as a hidden first element of an e-mail only', () => {
    const d = validateBlockDocument({ version: 1, blocks: [heading()], designTokens: {}, preheader: '  Votre colis est en route  ' });
    expect(d.preheader).toBe('Votre colis est en route');
    expect(renderBlocksToEmailHtml(d)).toMatch(/display:none[^"]*">Votre colis est en route</);
    expect(renderBlocksToLandingHtml(d)).not.toContain('Votre colis est en route');
    expect(validateBlockDocument({ version: 1, blocks: [heading()], designTokens: {} }).preheader).toBeUndefined();
  });

  it('gives every column of a landing row an id the editor can address', () => {
    const col = { id: 'c1', type: 'COLUMNS', container: base, props: { columns: [[heading()], [{ ...heading(), id: 'h2' }]], widths: [50, 50], gap: 8 } };
    const html = landing(doc([col]));
    expect(html).toContain('id="bc-c1-0"');
    expect(html).toContain('id="bc-c1-1"');
  });

  it('accepts an image block that has no image yet, and renders nothing for it', () => {
    const empty = { id: 'i1', type: 'IMAGE', container: base, props: { src: '', alt: '', width: 120, align: 'center', href: null, borderRadius: 0 } };
    const d = doc([empty]);
    expect(renderBlocksToLandingHtml(d)).not.toContain('<img');
    expect(renderBlocksToEmailHtml(d)).not.toContain('<img');
  });

  it('clips a zero-padding rounded card (split layouts), and not an ordinary one', () => {
    expect(landing(doc([heading()], { cardBackgroundColor: '#ffffff', cardPadding: 0, cardRadius: 20 }))).toContain('overflow:hidden');
    expect(landing(doc([heading()], { cardBackgroundColor: '#ffffff' }))).not.toContain('overflow:hidden');
  });
});

describe('Studio e-mail addressing', () => {
  it('gives every row and column of an e-mail an id, like the landing renderer', () => {
    const col = { id: 'c1', type: 'COLUMNS', container: base, props: { columns: [[heading()], [{ ...heading(), id: 'h2' }]], widths: [50, 50], gap: 8 } };
    const html = renderBlocksToEmailHtml(doc([heading({}, {}), col]));
    expect(html).toContain('<tr id="b-h1">');
    expect(html).toContain('<tr id="b-c1">');
    expect(html).toContain('id="bc-c1-0"');
    expect(html).toContain('id="bc-c1-1"');
    expect(html).toContain('<tr id="b-h2">');
  });
});
