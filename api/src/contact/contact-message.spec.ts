import { ContactMessageError, validateContactMessage } from './contact-message';

const base = (over: Record<string, unknown> = {}) => ({
  name: 'Camille Martin',
  email: 'camille@example.com',
  topic: 'produit',
  message: 'Bonjour, je souhaite en savoir plus sur votre produit.',
  ...over,
});

describe('validateContactMessage', () => {
  it('accepts a well-formed submission', () => {
    expect(validateContactMessage(base())).toEqual({
      name: 'Camille Martin',
      email: 'camille@example.com',
      organizationName: null,
      topic: 'produit',
      message: 'Bonjour, je souhaite en savoir plus sur votre produit.',
    });
  });

  it('trims and keeps an optional organization name', () => {
    const result = validateContactMessage(base({ organizationName: '  Acme SAS  ' }));
    expect(result?.organizationName).toBe('Acme SAS');
  });

  it('treats an empty or missing organization name as null', () => {
    expect(validateContactMessage(base({ organizationName: '' }))?.organizationName).toBeNull();
    expect(validateContactMessage(base({ organizationName: undefined }))?.organizationName).toBeNull();
  });

  it('returns null (not an error) on a honeypot hit, before any other validation runs', () => {
    expect(validateContactMessage({ website: 'http://spam.example', name: '', email: 'not-an-email', topic: 'x', message: '' })).toBeNull();
  });

  it('rejects anything that is not a plain object', () => {
    for (const bad of [null, undefined, 'x', 42, []]) {
      expect(() => validateContactMessage(bad)).toThrow(ContactMessageError);
    }
  });

  it('rejects a missing or oversized name', () => {
    expect(() => validateContactMessage(base({ name: '' }))).toThrow(ContactMessageError);
    expect(() => validateContactMessage(base({ name: 'x'.repeat(201) }))).toThrow(ContactMessageError);
  });

  it('rejects a malformed email', () => {
    expect(() => validateContactMessage(base({ email: 'not-an-email' }))).toThrow(ContactMessageError);
  });

  it('accepts the quote-request topic', () => {
    expect(validateContactMessage(base({ topic: 'devis' }))?.topic).toBe('devis');
  });

  it('rejects an unknown topic', () => {
    expect(() => validateContactMessage(base({ topic: 'something_else' }))).toThrow(ContactMessageError);
  });

  it('rejects a message that is too short or too long', () => {
    expect(() => validateContactMessage(base({ message: 'court' }))).toThrow(ContactMessageError);
    expect(() => validateContactMessage(base({ message: 'x'.repeat(4001) }))).toThrow(ContactMessageError);
  });

  it('rejects an oversized organization name', () => {
    expect(() => validateContactMessage(base({ organizationName: 'x'.repeat(256) }))).toThrow(ContactMessageError);
  });
});
