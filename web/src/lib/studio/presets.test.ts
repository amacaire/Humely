import { describe, expect, it } from 'vitest';
import { allBlockIds } from './doc-ops';
import { BLANK_EMAIL_PRESET, BLANK_PRESET, EMAIL_PRESETS, PAGE_PRESETS, presetsFor } from './presets';
import { checkQuality } from './quality';

describe('presets', () => {
  const pages = [BLANK_PRESET, ...PAGE_PRESETS];
  const mails = [BLANK_EMAIL_PRESET, ...EMAIL_PRESETS];

  it('offers eight sign-in layouts plus a blank page, and three e-mails plus a blank one', () => {
    expect(PAGE_PRESETS).toHaveLength(8);
    expect(EMAIL_PRESETS).toHaveLength(3);
    expect(presetsFor('page')).toHaveLength(9);
    expect(presetsFor('email')).toHaveLength(4);
  });

  it('builds a fresh document every time: no two builds share a block id', () => {
    for (const p of [...pages, ...mails]) {
      const a = allBlockIds(p.build());
      const b = allBlockIds(p.build());
      expect(new Set(a).size).toBe(a.length);
      expect(a.filter((id) => b.includes(id))).toEqual([]);
    }
  });

  it('has a unique id, name and description for each', () => {
    for (const set of [pages, mails]) {
      expect(new Set(set.map((p) => p.id)).size).toBe(set.length);
      for (const p of set) { expect(p.name.length).toBeGreaterThan(2); expect(p.description.length).toBeGreaterThan(10); }
    }
  });

  it('every sign-in preset is a working sign-in page: fields AND a submit button, readable contrast, no blocking finding', () => {
    for (const p of PAGE_PRESETS) {
      const d = p.build();
      const kinds = JSON.stringify(d.blocks);
      expect(kinds).toContain('"CREDENTIALS"');
      expect(kinds).toContain('"BUTTON"');
      const errors = checkQuality(d, { kind: 'page' }).filter((f) => f.severity === 'error' || f.id.startsWith('contrast'));
      expect(errors.map((f) => `${p.id}: ${f.message}`)).toEqual([]);
    }
  });

  it('every e-mail preset has a {{link}} to the simulation and passes the blocking checks', () => {
    for (const p of EMAIL_PRESETS) {
      const d = p.build();
      expect(JSON.stringify(d)).toContain('{{link}}');
      const errors = checkQuality(d, { kind: 'email', subject: 'Objet de test' }).filter((f) => f.severity === 'error' || f.id.startsWith('contrast'));
      expect(errors.map((f) => `${p.id}: ${f.message}`)).toEqual([]);
    }
  });

  it('stays inside the limits the server enforces (a preset the server refuses would be a broken start)', () => {
    const leaves = (d: ReturnType<(typeof PAGE_PRESETS)[number]['build']>) => d.blocks.flatMap((b) => (b.type === 'COLUMNS' ? b.props.columns.flat() : [b]));
    for (const p of [...pages, ...mails]) {
      const d = p.build();
      expect(d.designTokens.contentWidth).toBeGreaterThanOrEqual(320);
      expect(d.designTokens.contentWidth).toBeLessThanOrEqual(1100);
      for (const b of leaves(d)) {
        if (b.type === 'TEXT') { expect(b.props.fontSize, `${p.id} text`).toBeGreaterThanOrEqual(10); expect(b.props.fontSize, `${p.id} text`).toBeLessThanOrEqual(32); }
        if (b.type === 'HEADING') { expect(b.props.fontSize, `${p.id} heading`).toBeGreaterThanOrEqual(12); expect(b.props.fontSize, `${p.id} heading`).toBeLessThanOrEqual(48); }
        expect(b.container.paddingTop).toBeLessThanOrEqual(120);
        expect(b.container.paddingX).toBeLessThanOrEqual(120);
      }
    }
  });

  it('never writes a field name (a recipient\'s typing can never be posted by name)', () => {
    for (const p of PAGE_PRESETS) expect(JSON.stringify(p.build())).not.toMatch(/"name"\s*:/);
  });
});
