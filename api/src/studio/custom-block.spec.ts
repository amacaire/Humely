import { copyName, MAX_BLOCKS_PER_COMPONENT, normaliseCategory, normaliseComponentName, validateComponentBlocks } from './custom-block';

const container = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };
const text = (id: string, value = 'x') => ({ id, type: 'TEXT', container, props: { text: value, align: 'left', color: '#374151', fontSize: 15, bold: false, italic: false, underline: false } });

describe('custom components', () => {
  it('validates the blocks like a document: valid ones pass, asset references are reported', () => {
    const image = { id: 'i', type: 'IMAGE', container, props: { src: 'asset:11111111-1111-4111-8111-111111111111', alt: 'a', width: 100, align: 'center', href: null, borderRadius: 0 } };
    const r = validateComponentBlocks([text('a'), image]);
    expect(r.blocks).toHaveLength(2);
    expect(r.assetIds).toEqual(['11111111-1111-4111-8111-111111111111']);
  });
  it('refuses nothing, too many, and invalid blocks (a javascript: link)', () => {
    expect(() => validateComponentBlocks([])).toThrow(/au moins un bloc/);
    expect(() => validateComponentBlocks('x')).toThrow();
    expect(() => validateComponentBlocks(Array.from({ length: MAX_BLOCKS_PER_COMPONENT + 1 }, (_, i) => text(`t${i}`)))).toThrow(/au plus/);
    const bad = { id: 'b', type: 'BUTTON', container, props: { text: 'x', href: 'javascript:alert(1)', align: 'center', backgroundColor: '#000000', textColor: '#ffffff', borderRadius: 0, fullWidth: false, bold: false, paddingY: 10, paddingX: 10 } };
    expect(() => validateComponentBlocks([bad])).toThrow();
  });
  it('cleans names and categories', () => {
    expect(normaliseComponentName('  Mon   bloc  ')).toBe('Mon bloc');
    expect(() => normaliseComponentName('   ')).toThrow();
    expect(normaliseCategory(undefined)).toBe('Général');
    expect(normaliseCategory('  Pieds   de page ')).toBe('Pieds de page');
  });
  it('names a copy with the first free suffix, case-insensitively', () => {
    expect(copyName('Signature', ['Signature'])).toBe('Signature (copie)');
    expect(copyName('Signature', ['Signature', 'signature (copie)'])).toBe('Signature (copie 2)');
    expect(copyName('Signature (copie)', ['Signature', 'Signature (copie)'])).toBe('Signature (copie 2)');
    expect(copyName('x'.repeat(80), []).length).toBeLessThanOrEqual(80);
  });
});
