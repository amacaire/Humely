import { safeDisplayName, senderAddress } from './mail-address';

describe('sender display name', () => {
  it('keeps an ordinary name as it is', () => {
    expect(safeDisplayName('Service RH — Paie')).toBe('Service RH — Paie');
  });

  it('removes line breaks and control characters, which can never be part of a header line', () => {
    expect(safeDisplayName('Support\r\nBcc: spy@example.com')).toBe('Support Bcc: spy@example.com');
    expect(safeDisplayName('A\u0000B\u2028C')).toBe('A B C');
  });

  it('bounds the length and copes with nothing', () => {
    expect(safeDisplayName('x'.repeat(500))).toHaveLength(120);
    expect(safeDisplayName(null)).toBe('');
    expect(safeDisplayName(undefined)).toBe('');
  });

  it('always pairs the name with the given address, as two separate fields (never one concatenated string)', () => {
    const from = senderAddress('Support" <ceo@forged.example>, "x', 'sender@example.com');
    expect(from.address).toBe('sender@example.com');
    // The quote stays inside the name: nodemailer encodes { name, address } as one display name, it is never parsed as an address list.
    expect(from.name).toBe('Support" <ceo@forged.example>, "x');
  });
});
