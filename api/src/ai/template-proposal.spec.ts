import { validateBlockDocument, type TemplateBlockDocument } from '../common/template-compiler/block-schema';
import { applyOps, compactDocument, proposeFrom, sanitizeProposal } from './template-proposal';

const base = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };
const heading = (id: string, text = 'Connexion') => ({ id, type: 'HEADING', container: base, props: { text, level: 2, align: 'left', color: '#111111', fontSize: 24, bold: false, italic: false, underline: false } });
const button = { id: 'btn', type: 'BUTTON', container: base, props: { text: 'Se connecter', href: 'https://exemple.fr/go', align: 'center', backgroundColor: '#2563eb', textColor: '#ffffff', borderRadius: 8, fullWidth: false, bold: true, paddingY: 14, paddingX: 24 } };
const image = { id: 'img', type: 'IMAGE', container: base, props: { src: 'https://exemple.fr/logo.png', alt: 'Logo', width: 120, align: 'center', href: 'https://exemple.fr/x', borderRadius: 0 } };
const cols = { id: 'cols', type: 'COLUMNS', container: base, props: { columns: [[heading('h2', 'Gauche')], [{ id: 't1', type: 'TEXT', container: base, props: { text: 'Droite', align: 'left', color: '#374151', fontSize: 15, bold: false, italic: false, underline: false } }]], widths: [50, 50], gap: 16 } };
const doc = (): TemplateBlockDocument => validateBlockDocument({ version: 1, blocks: [heading('h1'), button, image, cols], designTokens: { primaryColor: '#2563eb' } });
const find = (d: TemplateBlockDocument, id: string) => JSON.stringify(d).includes(`"id":"${id}"`);

describe('template assistant — what a proposal may touch', () => {
  it('keeps allowed changes to existing blocks and to the page look', () => {
    const r = proposeFrom(doc(), { summary: 'Plus moderne', ops: [
      { op: 'set_page', changes: { primaryColor: '#7c3aed', cardRadius: 20 } },
      { op: 'update_block', id: 'h1', props: { color: '#0f172a', fontSize: 30, text: 'Bienvenue' }, container: { paddingTop: 24 } },
      { op: 'update_block', id: 't1', props: { text: 'À droite' } },
    ] });
    expect(r.summary).toBe('Plus moderne');
    expect(r.ops).toHaveLength(3);
    expect(r.doc!.designTokens.primaryColor).toBe('#7c3aed');
    expect(r.doc!.designTokens.cardRadius).toBe(20);
    const h1 = r.doc!.blocks[0] as unknown as { props: { text: string; fontSize: number }; container: { paddingTop: number } };
    expect(h1.props.text).toBe('Bienvenue');
    expect(h1.props.fontSize).toBe(30);
    expect(h1.container.paddingTop).toBe(24);
    expect(JSON.stringify(r.doc)).toContain('À droite');
  });

  it('never lets the assistant change a link, an image or a list of destinations', () => {
    const r = proposeFrom(doc(), { summary: 'x', ops: [
      { op: 'update_block', id: 'btn', props: { href: 'https://evil.example/steal', text: 'Valider' } },
      { op: 'update_block', id: 'img', props: { src: 'https://evil.example/pixel.png', href: 'https://evil.example', alt: 'Nouveau logo' } },
    ] });
    expect(JSON.stringify(r.doc)).not.toContain('evil.example');
    const out = r.doc!.blocks as unknown as { props: Record<string, unknown> }[];
    expect(out[1].props.href).toBe('https://exemple.fr/go');
    expect(out[1].props.text).toBe('Valider');
    expect(out[2].props.alt).toBe('Nouveau logo');
    expect(out[2].props.src).toBe('https://exemple.fr/logo.png');
    expect(r.dropped).toBe(0);
  });

  it('never lets the assistant slip a NEW link into a text through the inline markup', () => {
    const r = proposeFrom(doc(), { summary: '', ops: [
      { op: 'update_block', id: 't1', props: { text: 'Cliquez [ici](https://evil.example/steal)' } },
      { op: 'update_block', id: 't1', props: { text: 'Un texte **sans** lien' } },
    ] });
    expect(JSON.stringify(r.doc)).not.toContain('evil.example');
    expect(JSON.stringify(r.doc)).toContain('sans');
    expect(r.dropped).toBe(1);
  });

  it('drops unknown operations, unknown blocks and unknown properties — it cannot add or delete blocks', () => {
    const s = sanitizeProposal(doc(), { summary: '', ops: [
      { op: 'delete_block', id: 'h1' }, { op: 'insert_block', block: { type: 'TEXT' } },
      { op: 'update_block', id: 'ghost', props: { text: 'x' } },
      { op: 'update_block', id: 'h1', props: { onclick: 'alert(1)', html: '<b>x</b>' } },
      'not an object', null,
      { op: 'set_page', changes: { backgroundImage: 'data:...', __proto__: { polluted: true } } },
    ] });
    expect(s.ops).toEqual([]);
    expect(s.dropped).toBe(7);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('refuses a value the real validator refuses, and does not turn garbage into a default', () => {
    const r = proposeFrom(doc(), { summary: '', ops: [
      { op: 'update_block', id: 'h1', props: { color: 'url(javascript:alert(1))' } },
      { op: 'update_block', id: 'h1', props: { fontSize: 999 } },
      { op: 'set_page', changes: { primaryColor: 'expression(alert(1))' } },
      { op: 'set_page', changes: { cardRadius: 20, primaryColor: 'not a colour' } },
    ] });
    expect(r.ops).toHaveLength(1);
    expect(r.ops[0]).toEqual({ op: 'set_page', changes: { cardRadius: 20 } });
    expect(r.doc!.designTokens.primaryColor).toBe('#2563eb');
    expect(r.dropped).toBeGreaterThanOrEqual(4);
  });

  it('offers nothing — never a half-applied suggestion — when nothing survives', () => {
    const r = proposeFrom(doc(), { summary: 'Rien', ops: [{ op: 'update_block', id: 'h1', props: { fontSize: 999 } }] });
    expect(r.doc).toBeNull();
    expect(r.ops).toEqual([]);
    expect(proposeFrom(doc(), 'garbage').doc).toBeNull();
    expect(proposeFrom(doc(), { ops: 'nope' }).doc).toBeNull();
  });

  it('reaches blocks inside columns, and keeps the structure intact', () => {
    const r = proposeFrom(doc(), { summary: '', ops: [{ op: 'update_block', id: 'h2', props: { text: 'Côté gauche' } }, { op: 'update_block', id: 'cols', props: { gap: 32, stackOn: 'tablet' } }] });
    expect(JSON.stringify(r.doc)).toContain('Côté gauche');
    const c = r.doc!.blocks[3] as unknown as { props: { gap: number; stackOn: string; columns: unknown[][] } };
    expect(c.props.gap).toBe(32);
    expect(c.props.stackOn).toBe('tablet');
    expect(c.props.columns.map((x) => x.length)).toEqual([1, 1]);
    expect(r.doc!.blocks.map((b) => b.id)).toEqual(['h1', 'btn', 'img', 'cols']);
  });

  it('applies "null" to remove an optional container value, and never mutates its input', () => {
    const d = doc();
    const withWidth = applyOps(d, [{ op: 'update_block', id: 'h1', container: { maxWidth: 300 } }]);
    expect(JSON.stringify(d)).not.toContain('maxWidth');
    const removed = applyOps(withWidth, [{ op: 'update_block', id: 'h1', container: { maxWidth: null } }]);
    expect(JSON.stringify(removed)).not.toContain('maxWidth');
  });

  it('shows the model structure and editable values only: no image, link or embedded file', () => {
    const shown = JSON.stringify(compactDocument(doc()));
    expect(shown).not.toContain('exemple.fr');
    expect(shown).not.toContain('href');
    expect(shown).not.toContain('src');
    expect(shown).toContain('"id":"h1"');
    expect(shown).toContain('Connexion');
    expect(find(doc(), 'btn')).toBe(true);
  });
});
