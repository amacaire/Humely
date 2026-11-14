import { validateBlockDocument } from './block-schema';
import { renderBlocksToEmailHtml, renderBlocksToLandingHtml } from './blocks-renderer';
import { hashText, plainTextOf, plainTextState, renderBlocksToPlainText } from './plain-text';

const base = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };
const text = (id: string, value: string) => ({ id, type: 'TEXT', container: base, props: { text: value, align: 'left', color: '#374151', fontSize: 15, bold: false, italic: false, underline: false } });
const heading = (id: string, value: string) => ({ id, type: 'HEADING', container: base, props: { text: value, level: 2, align: 'left', color: '#111827', fontSize: 24, bold: true, italic: false, underline: false } });
const list = (ordered = false) => ({ id: 'l1', type: 'LIST', container: base, props: { ordered, items: ['Premier **point**', 'Second [lien](https://exemple.fr)'], color: '#374151', fontSize: 15, align: 'left' } });
const quote = { id: 'q1', type: 'QUOTE', container: base, props: { text: 'Un *beau* texte', author: 'Marie', accentColor: '#2563eb', color: '#374151', fontSize: 16 } };
const table = { id: 't1', type: 'TABLE', container: base, props: { rows: [['Date', 'Lieu'], ['12 nov.', 'Paris']], header: true, borderColor: '#e5e7eb', headerBackground: '#f3f4f6', color: '#374151', fontSize: 14 } };
const button = { id: 'b1', type: 'BUTTON', container: base, props: { text: 'Consulter', href: '{{link}}', align: 'center', backgroundColor: '#2563eb', textColor: '#ffffff', borderRadius: 8, fullWidth: false, bold: true, paddingY: 14, paddingX: 24 } };
const doc = (blocks: unknown[], extra: Record<string, unknown> = {}) => validateBlockDocument({ version: 1, blocks, designTokens: {}, ...extra });

describe('E-mail Studio blocks', () => {
  it('accepts an empty document (a blank canvas), and still rejects a malformed block list', () => {
    expect(validateBlockDocument({ version: 1, blocks: [], designTokens: {} }).blocks).toEqual([]);
    expect(() => validateBlockDocument({ version: 1, blocks: 'x', designTokens: {} })).toThrow();
    expect(renderBlocksToEmailHtml(doc([]))).toContain('<table');
  });

  it('renders text with inline emphasis and links, in both renderers, and escapes the rest', () => {
    const d = doc([text('t', 'Bonjour **vous**, voir [ici](https://exemple.fr) <b>x</b>')]);
    for (const html of [renderBlocksToEmailHtml(d), renderBlocksToLandingHtml(d)]) {
      expect(html).toContain('<strong>vous</strong>');
      expect(html).toContain('href="https://exemple.fr"');
      expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
      expect(html).not.toContain('<b>x</b>');
    }
  });

  it('renders a bulleted and a numbered list, a quotation with its author, and a table with its header row', () => {
    const html = renderBlocksToEmailHtml(doc([list(false), list(true), quote, table].map((b, i) => ({ ...b, id: `${b.id}${i}` }))));
    expect(html).toContain('<ul');
    expect(html).toContain('<ol');
    expect(html).toContain('<strong>point</strong>');
    expect(html).toContain('— Marie');
    expect(html).toContain('<em>beau</em>');
    expect(html).toMatch(/font-weight:bold;background-color:#f3f4f6">Date</);
    expect(html).toContain('>Paris</td>');
  });

  it('refuses ragged tables, oversized lists and a list without items', () => {
    const ragged = { ...table, props: { ...table.props, rows: [['a', 'b'], ['c']] } };
    expect(() => doc([ragged])).toThrow(/même nombre de colonnes/);
    expect(() => doc([{ ...list(), props: { ...list().props, items: [] } }])).toThrow();
    expect(() => doc([{ ...list(), props: { ...list().props, items: Array(31).fill('x') } }])).toThrow();
    expect(() => doc([{ ...table, props: { ...table.props, rows: [['1', '2', '3', '4', '5']] } }])).toThrow();
  });

  it('keeps an image caption, escaped, under the image', () => {
    const image = { id: 'i', type: 'IMAGE', container: base, props: { src: 'https://exemple.fr/a.png', alt: 'A', width: 200, align: 'center', href: null, borderRadius: 0, caption: 'Vue <de> face' } };
    const html = renderBlocksToEmailHtml(doc([image]));
    expect(html).toContain('Vue &lt;de&gt; face');
    expect(renderBlocksToEmailHtml(doc([{ ...image, props: { ...image.props, caption: '  ' } }]))).not.toContain('<p style="margin:6px 0 0');
  });
});

describe('plain-text alternative', () => {
  const d = doc([heading('h', 'Bonjour {{first_name}}'), text('t', 'Voir **ceci** : [le site](https://exemple.fr)'), list(false), quote, table, button]);

  it('is generated from the blocks: one paragraph per block, links written out, emphasis dropped, variables kept', () => {
    const out = renderBlocksToPlainText(d);
    expect(out).toContain('Bonjour {{first_name}}');
    expect(out).toContain('Voir ceci : le site (https://exemple.fr)');
    expect(out).toContain('- Premier point\n- Second lien (https://exemple.fr)');
    expect(out).toContain('> Un beau texte\n> — Marie');
    expect(out).toContain('Date | Lieu\n12 nov. | Paris');
    expect(out).toContain('Consulter : {{link}}');
    expect(out).not.toMatch(/[<>]b|\*\*/);
    expect(out.split('\n\n').length).toBe(6);
  });

  it('is empty for an empty document, and skips controls that mean nothing in text', () => {
    expect(renderBlocksToPlainText(doc([]))).toBe('');
    expect(renderBlocksToPlainText(doc([{ id: 'c', type: 'CREDENTIALS', container: base, props: { usernameLabel: 'a', usernamePlaceholder: 'b', passwordLabel: 'c', passwordPlaceholder: 'd', borderRadius: 8 } }]))).toBe('');
  });

  it('uses the person\'s own text when there is one, and tells when the blocks have moved on since', () => {
    expect(plainTextState(d)).toBe('auto');
    const generated = renderBlocksToPlainText(d);
    const manual = doc(d.blocks, { plainText: { text: 'Mon texte à moi', basedOn: hashText(generated) } });
    expect(plainTextOf(manual)).toBe('Mon texte à moi');
    expect(plainTextState(manual)).toBe('manual');
    const moved = doc([...d.blocks, text('x', 'Un nouveau paragraphe')], { plainText: { text: 'Mon texte à moi', basedOn: hashText(generated) } });
    expect(plainTextOf(moved)).toBe('Mon texte à moi'); // never silently replaced
    expect(plainTextState(moved)).toBe('stale');
  });

  it('validates a hand-written text: bounded, control characters removed', () => {
    const r = doc([text('t', 'x')], { plainText: { text: 'a\u0000b\u0007c\nd', basedOn: 'h' } });
    expect(r.plainText?.text).toBe('abc\nd');
    expect(() => doc([text('t', 'x')], { plainText: { text: 'x'.repeat(20001), basedOn: 'h' } })).toThrow();
    expect(doc([text('t', 'x')], { plainText: { text: '   ', basedOn: 'h' } }).plainText?.text).toBe('   ');
  });
});

describe('plain substitution (subject and text part)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { renderPlainTemplate, renderTemplate } = require('../template-renderer');
  it('keeps the characters as they are, where HTML rendering would escape them', () => {
    expect(renderTemplate('{{company_name}}', { company_name: 'Dupont & Fils' })).toBe('Dupont &amp; Fils');
    expect(renderPlainTemplate('Bonjour {{company_name}}', { company_name: 'Dupont & Fils' })).toBe('Bonjour Dupont & Fils');
  });
  it('removes line breaks from a value so it cannot split a header, and leaves unknown placeholders', () => {
    expect(renderPlainTemplate('{{first_name}}|{{x}}', { first_name: 'A\r\nBcc: x' })).toBe('A  Bcc: x|{{x}}');
  });
});

describe('plainTextForTemplate (frozen into a campaign snapshot)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { plainTextForTemplate } = require('./plain-text');
  const d = doc([text('t', 'Bonjour {{first_name}}'), button]);
  it('gives the generated text of a visual template, variables intact for send time', () => {
    expect(plainTextForTemplate({ editorMode: 'VISUAL', blocks: d })).toBe('Bonjour {{first_name}}\n\nConsulter : {{link}}');
  });
  it('gives the hand-written text when there is one', () => {
    const manual = doc(d.blocks, { plainText: { text: 'Mon texte {{first_name}}', basedOn: 'x' } });
    expect(plainTextForTemplate({ editorMode: 'VISUAL', blocks: manual })).toBe('Mon texte {{first_name}}');
  });
  it('gives nothing for an HTML template, a missing document, an empty one or a document that no longer validates', () => {
    expect(plainTextForTemplate({ editorMode: 'HTML', blocks: d })).toBeUndefined();
    expect(plainTextForTemplate({ editorMode: 'VISUAL', blocks: null })).toBeUndefined();
    expect(plainTextForTemplate({ editorMode: 'VISUAL', blocks: doc([]) })).toBeUndefined();
    expect(plainTextForTemplate({ editorMode: 'VISUAL', blocks: { version: 9 } })).toBeUndefined();
  });
});
