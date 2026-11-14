import { describe, expect, it } from 'vitest';
import { createColumnsBlock, createLeafBlock, emptyDocument, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';
import { checkQuality, contrastRatio, parseColor, qualitySummary } from './quality';

const doc = (blocks: TemplateBlock[], tokens: Partial<TemplateBlockDocument['designTokens']> = {}): TemplateBlockDocument => ({ ...emptyDocument(), blocks, designTokens: { ...emptyDocument().designTokens, ...tokens } });
const leaf = <T extends TemplateBlock>(type: Parameters<typeof createLeafBlock>[0], props: Record<string, unknown> = {}, container: Record<string, unknown> = {}): T => {
  const b = createLeafBlock(type, '#2563eb');
  return { ...b, container: { ...b.container, ...container }, props: { ...b.props, ...props } } as unknown as T;
};
const ids = (f: { id: string }[]) => f.map((x) => x.id.split(':')[0]);

describe('colours', () => {
  it('parses hex, rgb() and names, and says nothing about what it cannot read', () => {
    expect(parseColor('#fff')).toEqual([255, 255, 255]);
    expect(parseColor('#112233')).toEqual([17, 34, 51]);
    expect(parseColor('rgba(10, 20, 30, 0.5)')).toEqual([10, 20, 30]);
    expect(parseColor('red')).toEqual([255, 0, 0]);
    expect(parseColor('var(--x)')).toBeNull();
    expect(parseColor(null)).toBeNull();
  });
  it('computes the WCAG ratio', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
    expect(contrastRatio('nope', '#fff')).toBeNull();
  });
});

describe('contrast findings', () => {
  it('flags a pale text on the page background, against the card when there is one', () => {
    const t = leaf<TemplateBlock>('TEXT', { color: '#cccccc' });
    expect(ids(checkQuality(doc([t]), { kind: 'page' }))).toContain('contrast');
    // The same text is fine on a dark card.
    expect(ids(checkQuality(doc([t], { cardBackgroundColor: '#0f172a' }), { kind: 'page' }))).not.toContain('contrast');
  });
  it('uses a block\'s own background, and a column\'s', () => {
    const onBand = leaf<TemplateBlock>('TEXT', { color: '#ffffff' }, { backgroundColor: '#fde68a' });
    expect(ids(checkQuality(doc([onBand]), { kind: 'page' }))).toContain('contrast');
    const c = createColumnsBlock(2);
    const inDark = leaf<TemplateBlock>('TEXT', { color: '#ffffff' });
    const col = { ...c, props: { ...c.props, columns: [[inDark], []], columnStyles: [{ backgroundColor: '#1e293b', paddingTop: 0, paddingBottom: 0, paddingX: 0 }, { backgroundColor: null, paddingTop: 0, paddingBottom: 0, paddingX: 0 }] } } as TemplateBlock;
    expect(ids(checkQuality(doc([col]), { kind: 'page' }))).not.toContain('contrast');
  });
  it('is more lenient for large text, and checks the button against its own colour', () => {
    const large = leaf<TemplateBlock>('HEADING', { color: '#8a8a8a', fontSize: 30 });
    expect(ids(checkQuality(doc([large]), { kind: 'page' }))).not.toContain('contrast');
    const btn = leaf<TemplateBlock>('BUTTON', { textColor: '#ffffff', backgroundColor: '#fde047' });
    expect(ids(checkQuality(doc([btn]), { kind: 'page' }))).toContain('contrast');
  });
});

describe('sign-in page checks', () => {
  it('requires a button when there are fields: otherwise the awareness journey can never start', () => {
    const f = checkQuality(doc([leaf('HEADING'), leaf('CREDENTIALS')]), { kind: 'page' });
    expect(f.find((x) => x.id === 'no-submit')?.severity).toBe('error');
    expect(ids(checkQuality(doc([leaf('HEADING'), leaf('CREDENTIALS'), leaf('BUTTON')]), { kind: 'page' }))).not.toContain('no-submit');
  });
  it('says so when it is not a sign-in page at all, and when there is no heading', () => {
    expect(ids(checkQuality(doc([leaf('TEXT')]), { kind: 'page' }))).toEqual(expect.arrayContaining(['no-fields', 'no-heading']));
  });
  it('warns about several level-1 headings and empty blocks', () => {
    const h = (id: string) => ({ ...leaf<TemplateBlock>('HEADING', { level: 1 }), id });
    expect(ids(checkQuality(doc([h('a'), h('b')]), { kind: 'page' }))).toContain('many-h1');
    expect(ids(checkQuality(doc([leaf('TEXT', { text: '  ' })]), { kind: 'page' }))).toContain('empty-text');
  });
  it('notes an image without alternative text, and an empty image block', () => {
    expect(ids(checkQuality(doc([leaf('IMAGE', { src: 'https://x.fr/a.png', alt: '' })]), { kind: 'page' }))).toContain('missing-alt');
    expect(ids(checkQuality(doc([leaf('IMAGE', { src: '' })]), { kind: 'page' }))).toContain('missing-image');
  });
});

describe('e-mail checks', () => {
  it('requires a subject and a {{link}}', () => {
    const f = checkQuality(doc([leaf('TEXT'), leaf('BUTTON', { href: '#' })]), { kind: 'email', subject: '' });
    expect(ids(f)).toEqual(expect.arrayContaining(['no-subject', 'no-simulation-link', 'dead-link']));
    const good = checkQuality(doc([leaf('TEXT'), leaf('BUTTON', { href: '{{link}}' })]), { kind: 'email', subject: 'Votre colis' });
    expect(ids(good)).not.toContain('no-subject');
    expect(ids(good)).not.toContain('no-simulation-link');
  });
  it('flags a long subject, a wide layout, and an image embedded in the message', () => {
    const f = checkQuality(doc([leaf('IMAGE', { src: 'data:image/png;base64,AAAA', alt: 'x' }), leaf('BUTTON', { href: '{{link}}' })], { contentWidth: 700 }), { kind: 'email', subject: 'x'.repeat(90) });
    expect(ids(f)).toEqual(expect.arrayContaining(['long-subject', 'wide-mail', 'inline-image']));
  });
});

describe('ordering and summary', () => {
  it('lists errors first and counts by gravity', () => {
    const f = checkQuality(doc([leaf('TEXT', { text: '' }), leaf('CREDENTIALS')]), { kind: 'page' });
    expect(f[0].severity).toBe('error');
    const s = qualitySummary(f);
    expect(s.errors).toBeGreaterThan(0);
    expect(s.errors + s.warnings + s.infos).toBe(f.length);
  });
  it('flags an empty document', () => {
    expect(ids(checkQuality(emptyDocument(), { kind: 'page' }))).toContain('empty');
  });
});

describe('e-mail checks added with the Email Studio', () => {
  const mail = (blocks: TemplateBlockDocument['blocks'], extra: Partial<TemplateBlockDocument> = {}): TemplateBlockDocument => ({ ...emptyDocument(), blocks, ...extra });
  const text = (value: string) => { const b = createLeafBlock('TEXT', '#2563eb'); if (b.type === 'TEXT') b.props.text = value; return b; };
  const ids = (doc: TemplateBlockDocument, ctx: Partial<Parameters<typeof checkQuality>[1]> = {}) => checkQuality(doc, { kind: 'email', subject: 'Objet', ...ctx }).map((f) => f.id.split(':')[0]);

  it('blocks an unknown variable in the body, the subject or the preheader', () => {
    expect(ids(mail([text('Bonjour {{prenom}}')]))).toContain('unknown-variable-{{prenom}}');
    expect(ids(mail([text('Bonjour')]), { subject: 'Salut {{nom_complet}}' })).toContain('unknown-variable-{{nom_complet}}');
    expect(ids(mail([text('Bonjour')], { preheader: '{{oops}}' }))).toContain('unknown-variable-{{oops}}');
    expect(ids(mail([text('Bonjour {{first_name}}')]))).not.toContain('unknown-variable-{{first_name}}');
    expect(checkQuality(mail([text('{{x}}')]), { kind: 'email', subject: 'o' }).find((f) => f.id.startsWith('unknown-variable'))?.severity).toBe('error');
  });

  it('offers a one-click fix for a dead button, and for a text version that fell behind', () => {
    const button = createLeafBlock('BUTTON', '#2563eb');
    if (button.type === 'BUTTON') button.props.href = '#';
    const dead = checkQuality(mail([button]), { kind: 'email', subject: 'o' }).find((f) => f.id.startsWith('dead-link'));
    expect(dead?.fix?.id).toBe('link-variable');
    const stale = checkQuality(mail([text('a')]), { kind: 'email', subject: 'o', plainTextState: 'stale' }).find((f) => f.id === 'stale-text');
    expect(stale?.severity).toBe('warning');
    expect(stale?.fix?.id).toBe('regenerate-text');
    expect(checkQuality(mail([text('a')]), { kind: 'email', subject: 'o', plainTextState: 'manual' }).some((f) => f.id === 'stale-text')).toBe(false);
  });

  it('warns about an image wider than the message, and an empty list', () => {
    const image = createLeafBlock('IMAGE', '#2563eb');
    if (image.type === 'IMAGE') { image.props.src = 'https://exemple.fr/a.png'; image.props.alt = 'x'; image.props.width = 800; }
    expect(ids(mail([image]))).toContain('wide-image');
    const list = createLeafBlock('LIST', '#2563eb');
    if (list.type === 'LIST') list.props.items = ['', ' '];
    expect(ids(mail([list]))).toContain('empty-text');
  });
});
