import { sanitizeDesignTokens, type Shadow } from '../common/template-compiler/block-schema';

// Pure module (Jest-testable). A brand kit is the handful of values that make pages and e-mails look like one company; the
// editor COPIES them into a document when a kit is applied, so editing a kit later never reaches a template that already used it.
export type BrandKitTokens = {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  cardBackgroundColor: string | null;
  fontFamily: string;
  cardRadius: number;
  cardShadow: Shadow;
  cardPadding: number;
  buttonRadius: number;
};

const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+)$/;

export function validateBrandKitTokens(raw: unknown): BrandKitTokens {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const base = sanitizeDesignTokens(source);
  return {
    primaryColor: base.primaryColor,
    secondaryColor: typeof source.secondaryColor === 'string' && SAFE_COLOR.test(source.secondaryColor) ? source.secondaryColor : '#0f172a',
    backgroundColor: base.backgroundColor,
    cardBackgroundColor: base.cardBackgroundColor ?? null,
    fontFamily: base.fontFamily,
    cardRadius: base.cardRadius ?? 12,
    cardShadow: base.cardShadow ?? 'none',
    cardPadding: base.cardPadding ?? 32,
    buttonRadius: typeof source.buttonRadius === 'number' && source.buttonRadius >= 0 && source.buttonRadius <= 40 ? source.buttonRadius : 8,
  };
}
