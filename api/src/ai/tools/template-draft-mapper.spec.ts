import { validateBlockDocument } from '../../common/template-compiler/block-schema';
import { buildBlockDocument, type RawTemplate } from './template-draft-mapper';

describe('buildBlockDocument', () => {
  it('maps every drafted block type and produces a document that passes the real validator', () => {
    const input: RawTemplate = {
      kind: 'EMAIL',
      name: 'Faux e-mail RH',
      blocks: [
        { type: 'HEADING', text: 'Action requise', level: 1 },
        { type: 'TEXT', text: 'Bonjour {{first_name}},' },
        { type: 'ALERT', text: 'Votre accès va expirer', variant: 'danger' },
        { type: 'DIVIDER' },
        { type: 'SPACER' },
        { type: 'BUTTON', text: 'Me connecter', href: '{{link}}' },
        { type: 'CREDENTIALS', usernameLabel: 'Identifiant' },
        { type: 'OTP', digits: 6 },
        { type: 'SSO', providers: ['google', 'microsoft'] },
      ],
    };

    const doc = buildBlockDocument(input);
    expect(() => validateBlockDocument(doc)).not.toThrow();
    expect(doc.blocks).toHaveLength(9);
  });

  it('gives every block a unique, non-empty id', () => {
    const doc = buildBlockDocument({ blocks: [{ type: 'TEXT' }, { type: 'TEXT' }, { type: 'DIVIDER' }] });
    const ids = doc.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });

  it('replaces an unsafe href with {{link}} rather than letting the whole draft fail validation', () => {
    const doc = buildBlockDocument({ blocks: [{ type: 'BUTTON', text: 'Go', href: 'javascript:alert(1)' }] });
    const button = doc.blocks[0];
    if (button.type !== 'BUTTON') throw new Error('expected a BUTTON block');
    expect(button.props.href).toBe('{{link}}');
    expect(() => validateBlockDocument(doc)).not.toThrow();
  });

  it('accepts a real https:// href and a {{variable}} placeholder as-is', () => {
    const doc = buildBlockDocument({
      blocks: [
        { type: 'BUTTON', text: 'A', href: 'https://example.com' },
        { type: 'SSO', href: '{{link}}' },
      ],
    });
    const button = doc.blocks[0];
    const sso = doc.blocks[1];
    if (button.type !== 'BUTTON' || sso.type !== 'SSO') throw new Error('unexpected block types');
    expect(button.props.href).toBe('https://example.com');
    expect(sso.props.href).toBe('{{link}}');
  });

  it('defaults an unknown or missing block type to TEXT rather than throwing', () => {
    const doc = buildBlockDocument({ blocks: [{ type: 'IMAGE', text: 'x' }, {}] });
    expect(doc.blocks.every((b) => b.type === 'TEXT')).toBe(true);
  });

  it('falls back to the default primary color when the model supplies an invalid one', () => {
    expect(buildBlockDocument({ blocks: [{ type: 'TEXT' }], primaryColor: 'not-a-color' }).designTokens.primaryColor).toBe('#2563eb');
    expect(buildBlockDocument({ blocks: [{ type: 'TEXT' }], primaryColor: '#ff0000' }).designTokens.primaryColor).toBe('#ff0000');
  });

  it('lets the validator accept an empty block list (a blank canvas is a legitimate document): the generators refuse an EMPTY GENERATION themselves', () => {
    expect(validateBlockDocument(buildBlockDocument({ blocks: [] })).blocks).toEqual([]);
  });
});
