import { corsOrigins } from './cors-origins';

describe('corsOrigins', () => {
  it('keeps answering any origin when CORS_ORIGINS is not set', () => {
    expect(corsOrigins(undefined)).toBe(true);
    expect(corsOrigins('  ')).toBe(true);
  });

  it('restricts to the listed origins, normalised and deduplicated', () => {
    expect(corsOrigins('https://app.humely.io, https://admin.humely.io/, https://app.humely.io/x')).toEqual(['https://app.humely.io', 'https://admin.humely.io']);
  });

  it('refuses to start with an invalid entry rather than silently opening everything', () => {
    expect(() => corsOrigins('app.humely.io')).toThrow(/invalide/);
  });
});
