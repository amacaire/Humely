import { MAX_SENDER_NAME, cleanSenderName } from './brand-rules';

describe('the cabinet sender name', () => {
  it('keeps a plain name', () => expect(cleanSenderName('Cabinet Dupont & Fils')).toBe('Cabinet Dupont & Fils'));
  it('drops what could break or inject into a header', () => {
    expect(cleanSenderName('Cabinet\r\nBcc: evil@example.com')).toBe('Cabinet Bcc: evil@example.com');
    expect(cleanSenderName('<script>alert(1)</script>')).toBe('script alert(1) /script');
    expect(cleanSenderName('A"B;C\\D')).toBe('A B C D');
    expect(cleanSenderName('x\u0000y\u007fz')).toBe('x y z');
  });
  it('collapses spaces, trims and caps the length', () => {
    expect(cleanSenderName('  a   b  ')).toBe('a b');
    expect(cleanSenderName('x'.repeat(500))).toHaveLength(MAX_SENDER_NAME);
  });
  it('is null when nothing is left, or not a string', () => {
    expect(cleanSenderName('   ')).toBeNull();
    expect(cleanSenderName('<>"')).toBeNull();
    expect(cleanSenderName(undefined)).toBeNull();
    expect(cleanSenderName(42)).toBeNull();
  });
});

import { displayNameFor } from './brand-rules';
describe('the e-mail display name', () => {
  it('an explicit override wins, then the cabinet brand, then the configured identity', () => {
    expect(displayNameFor({ override: 'Formation', brand: 'Cabinet', configured: 'Client SMTP' })).toBe('Formation');
    expect(displayNameFor({ override: null, brand: 'Cabinet', configured: 'Client SMTP' })).toBe('Cabinet');
    expect(displayNameFor({ override: '  ', brand: '', configured: 'Client SMTP' })).toBe('Client SMTP');
    expect(displayNameFor({ configured: 'Humely' })).toBe('Humely');
  });
});
