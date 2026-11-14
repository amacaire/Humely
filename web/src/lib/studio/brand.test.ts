import { describe, expect, it } from 'vitest';
import { BRAND_PRESETS, applyBrand, brandFromDocument, type BrandTokens } from './brand';
import { PAGE_PRESETS } from './presets';
import { getBlock } from './doc-ops';
import type { ButtonBlock } from '../template-blocks';

const kit: BrandTokens = { primaryColor: '#7c3aed', secondaryColor: '#111827', backgroundColor: '#f5f3ff', cardBackgroundColor: '#fafafa', fontFamily: 'Georgia, serif', cardRadius: 24, cardShadow: 'lg', cardPadding: 48, buttonRadius: 4 };

describe('applyBrand', () => {
  const base = PAGE_PRESETS[0].build(); // "Carte centrée": primary #2563eb, white card

  it('moves the old primary colour on to the new one — on buttons AND wherever else it was used — and nothing else', () => {
    const out = applyBrand(base, kit);
    const button = out.blocks.find((b) => b.type === 'BUTTON') as ButtonBlock;
    expect(button.props.backgroundColor).toBe('#7c3aed');
    expect(button.props.borderRadius).toBe(4);
    expect(button.props.textColor).toBe('#ffffff');
    const logo = out.blocks[0] as { props: { color: string } };
    expect(logo.props.color).toBe('#7c3aed');
    const title = out.blocks[1] as { props: { color: string } };
    expect(title.props.color).toBe('#0f172a'); // a hand-picked colour is left alone
  });

  it('applies the page look: background, font, and the card\'s colour and shape', () => {
    const t = applyBrand(base, kit).designTokens;
    expect(t).toMatchObject({ primaryColor: '#7c3aed', backgroundColor: '#f5f3ff', fontFamily: 'Georgia, serif', cardBackgroundColor: '#fafafa', cardRadius: 24, cardShadow: 'lg', cardPadding: 48 });
  });

  it('does not add a card to a page without one, nor touch a zero-padding card', () => {
    const minimal = PAGE_PRESETS[1].build();
    expect(applyBrand(minimal, kit).designTokens.cardBackgroundColor).toBeNull();
    const split = PAGE_PRESETS[4].build();
    expect(applyBrand(split, kit).designTokens.cardPadding).toBe(0);
  });

  it('copies: the input document is untouched, and the result keeps no reference to the kit', () => {
    const before = JSON.stringify(base);
    const out = applyBrand(base, kit);
    expect(JSON.stringify(base)).toBe(before);
    expect(JSON.stringify(out)).not.toContain('secondaryColor');
  });

  it('reaches the buttons and colours inside columns too', () => {
    const illustration = PAGE_PRESETS[2].build();
    const out = applyBrand(illustration, { ...kit });
    const cols = out.blocks[0] as unknown as { props: { columns: { type: string; props: { borderRadius?: number } }[][]; columnStyles: { backgroundColor: string }[] } };
    const btn = cols.props.columns[1].find((b) => b.type === 'BUTTON')!;
    expect(btn.props.borderRadius).toBe(4);
    // the brand panel used the old primary-ish blue only if it matched exactly: here it is its own #1d4ed8, so it is kept
    expect(cols.props.columnStyles[0].backgroundColor).toBe('#1d4ed8');
    expect(getBlock(out, cols.props.columns[1][0] as never)).toBeNull();
  });

  it('ships six presets, every one a valid kit', () => {
    expect(BRAND_PRESETS).toHaveLength(6);
    for (const p of BRAND_PRESETS) {
      expect(p.tokens.primaryColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.tokens.buttonRadius).toBeLessThanOrEqual(40);
    }
  });

  it('reads a kit back from a document', () => {
    const k = brandFromDocument(applyBrand(base, kit));
    expect(k).toMatchObject({ primaryColor: '#7c3aed', cardRadius: 24, buttonRadius: 4, fontFamily: 'Georgia, serif' });
  });
});
