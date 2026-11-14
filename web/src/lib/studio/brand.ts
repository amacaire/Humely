import type { Shadow, TemplateBlock, TemplateBlockDocument } from '../template-blocks';

// Visual identity for the Studio. A brand kit is applied by COPYING its values into a document — the document keeps no link to
// the kit — so changing or deleting a kit later cannot alter a page or e-mail that already used it. Applying is also explicit
// about what it touches: the page's colours, font and card shape, and the elements that carried the OLD primary colour (they
// follow it to the new one); every other colour a person chose by hand is left alone.

export type BrandTokens = {
  primaryColor: string; secondaryColor: string; backgroundColor: string; cardBackgroundColor: string | null; fontFamily: string;
  cardRadius: number; cardShadow: Shadow; cardPadding: number; buttonRadius: number;
};

export const FONT_CHOICES: { label: string; value: string }[] = [
  { label: 'Système (Helvetica, Arial)', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Moderne (Segoe UI)', value: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
  { label: 'Classique (Georgia)', value: 'Georgia, serif' },
  { label: 'Technique (Verdana)', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Neutre (Trebuchet)', value: "'Trebuchet MS', Helvetica, sans-serif" },
];

export const BRAND_PRESETS: { id: string; name: string; tokens: BrandTokens }[] = [
  { id: 'corporate', name: 'Corporate bleu', tokens: { primaryColor: '#2563eb', secondaryColor: '#0f172a', backgroundColor: '#eef2f7', cardBackgroundColor: '#ffffff', fontFamily: FONT_CHOICES[0].value, cardRadius: 16, cardShadow: 'md', cardPadding: 40, buttonRadius: 10 } },
  { id: 'finance', name: 'Finance sobre', tokens: { primaryColor: '#0f4c81', secondaryColor: '#1f2937', backgroundColor: '#f3f4f6', cardBackgroundColor: '#ffffff', fontFamily: FONT_CHOICES[2].value, cardRadius: 6, cardShadow: 'sm', cardPadding: 36, buttonRadius: 4 } },
  { id: 'health', name: 'Santé apaisante', tokens: { primaryColor: '#0d9488', secondaryColor: '#134e4a', backgroundColor: '#f0fdfa', cardBackgroundColor: '#ffffff', fontFamily: FONT_CHOICES[1].value, cardRadius: 20, cardShadow: 'md', cardPadding: 40, buttonRadius: 24 } },
  { id: 'tech', name: 'Tech violet', tokens: { primaryColor: '#7c3aed', secondaryColor: '#1e1b4b', backgroundColor: '#f5f3ff', cardBackgroundColor: '#ffffff', fontFamily: FONT_CHOICES[1].value, cardRadius: 18, cardShadow: 'lg', cardPadding: 40, buttonRadius: 12 } },
  { id: 'industry', name: 'Industrie orange', tokens: { primaryColor: '#c2410c', secondaryColor: '#292524', backgroundColor: '#fafaf9', cardBackgroundColor: '#ffffff', fontFamily: FONT_CHOICES[3].value, cardRadius: 8, cardShadow: 'sm', cardPadding: 36, buttonRadius: 6 } },
  { id: 'dark', name: 'Nuit', tokens: { primaryColor: '#38bdf8', secondaryColor: '#e2e8f0', backgroundColor: '#0f172a', cardBackgroundColor: '#1e293b', fontFamily: FONT_CHOICES[1].value, cardRadius: 16, cardShadow: 'lg', cardPadding: 40, buttonRadius: 10 } },
];

const same = (a: unknown, b: string) => typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Every colour-like prop of a block that equals `from` becomes `to` — only exact matches, so hand-picked colours survive. */
function recolor(block: TemplateBlock, from: string, to: string): TemplateBlock {
  const props = { ...(block.props as Record<string, unknown>) };
  for (const key of ['color', 'backgroundColor', 'buttonColor', 'textColor']) if (same(props[key], from)) props[key] = to;
  const container = { ...block.container };
  if (same(container.backgroundColor, from)) container.backgroundColor = to;
  if (block.type === 'COLUMNS') {
    return { ...block, container, props: { ...block.props, columns: block.props.columns.map((col) => col.map((leaf) => recolor(leaf, from, to) as never)), columnStyles: block.props.columnStyles?.map((s) => (same(s.backgroundColor, from) ? { ...s, backgroundColor: to } : s)) } } as TemplateBlock;
  }
  return { ...block, container, props } as TemplateBlock;
}

export function applyBrand(doc: TemplateBlockDocument, brand: BrandTokens): TemplateBlockDocument {
  const oldPrimary = doc.designTokens.primaryColor;
  const hasCard = Boolean(doc.designTokens.cardBackgroundColor);
  const blocks = doc.blocks.map((b) => {
    const recolored = oldPrimary.toLowerCase() === brand.primaryColor.toLowerCase() ? b : recolor(b, oldPrimary, brand.primaryColor);
    const withButtons = (x: TemplateBlock): TemplateBlock => {
      if (x.type === 'BUTTON') return { ...x, props: { ...x.props, borderRadius: brand.buttonRadius } };
      if (x.type === 'COLUMNS') return { ...x, props: { ...x.props, columns: x.props.columns.map((col) => col.map((l) => withButtons(l) as never)) } };
      return x;
    };
    return withButtons(recolored);
  });
  const tokens = { ...doc.designTokens, primaryColor: brand.primaryColor, backgroundColor: brand.backgroundColor, fontFamily: brand.fontFamily };
  // The card's shape and colour only follow the kit when the page HAS a card: applying an identity must not add or remove a layout element.
  if (hasCard && brand.cardBackgroundColor) {
    tokens.cardBackgroundColor = brand.cardBackgroundColor;
    tokens.cardRadius = brand.cardRadius;
    tokens.cardShadow = brand.cardShadow;
    if ((doc.designTokens.cardPadding ?? 32) !== 0) tokens.cardPadding = brand.cardPadding;
  }
  // A gradient or image behind the page would hide the kit's background colour: it stays as the author set it.
  return { ...doc, blocks, designTokens: tokens };
}

/** The values of the document's current look, as a kit — what "Enregistrer cette identité" stores. */
export function brandFromDocument(doc: TemplateBlockDocument): BrandTokens {
  const t = doc.designTokens;
  const firstButton = doc.blocks.flatMap((b) => (b.type === 'COLUMNS' ? b.props.columns.flat() : [b])).find((b) => b.type === 'BUTTON');
  return {
    primaryColor: t.primaryColor, secondaryColor: '#0f172a', backgroundColor: t.backgroundColor, cardBackgroundColor: t.cardBackgroundColor,
    fontFamily: t.fontFamily, cardRadius: t.cardRadius ?? 12, cardShadow: t.cardShadow ?? 'none', cardPadding: t.cardPadding ?? 32,
    buttonRadius: firstButton?.type === 'BUTTON' ? firstButton.props.borderRadius : 8,
  };
}
