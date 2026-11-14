import { validateBrandKitTokens } from './brand-kit';

describe('validateBrandKitTokens', () => {
  it('keeps valid values and defaults the rest', () => {
    expect(validateBrandKitTokens({ primaryColor: '#7c3aed', secondaryColor: '#111827', cardRadius: 20, cardShadow: 'lg', buttonRadius: 12, fontFamily: 'Georgia, serif' })).toMatchObject({ primaryColor: '#7c3aed', secondaryColor: '#111827', cardRadius: 20, cardShadow: 'lg', buttonRadius: 12, fontFamily: 'Georgia, serif', cardPadding: 32 });
  });

  it('drops anything that is not a plain colour, a known shadow or a bounded number', () => {
    const out = validateBrandKitTokens({ primaryColor: 'url(javascript:alert(1))', secondaryColor: 'red;background:url(x)', cardShadow: 'huge', buttonRadius: 999, fontFamily: 'a{b}' });
    expect(out.primaryColor).toBe('#2563eb');
    expect(out.secondaryColor).toBe('#0f172a');
    expect(out.cardShadow).toBe('none');
    expect(out.buttonRadius).toBe(8);
    expect(out.fontFamily).toBe('Helvetica, Arial, sans-serif');
  });

  it('accepts nothing at all', () => {
    expect(validateBrandKitTokens(null).primaryColor).toBe('#2563eb');
  });
});
