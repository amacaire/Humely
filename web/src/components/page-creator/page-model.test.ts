import { describe, expect, it } from 'vitest';
import { BRIEF_MAX } from '../email-creator/creator-model';
import { createLeafBlock, emptyDocument, type TemplateBlockDocument } from '../../lib/template-blocks';
import { LOOKS, PAGE_ELEMENTS, PAGE_SUGGESTIONS, applyLook, composePageBrief, draftAccent, draftStructure, readableOn, type PageBriefInput } from './page-model';

const base: PageBriefInput = { description: 'Une page de connexion au portail RH.', service: '', elements: [], tone: null, difficulty: null, goal: '', language: null };
const draft = (): TemplateBlockDocument => ({ ...emptyDocument(), blocks: [createLeafBlock('HEADING', '#2563eb'), createLeafBlock('TEXT', '#2563eb'), createLeafBlock('BUTTON', '#7c3aed')], designTokens: { ...emptyDocument().designTokens, primaryColor: '#0f4c81' } });

describe('composePageBrief', () => {
  it('is the description alone when nothing is chosen', () => expect(composePageBrief(base)).toBe(base.description));
  it('adds one line per guided choice, in reading order', () => {
    const out = composePageBrief({ ...base, service: 'Le portail RH.', elements: ['login', 'notice'], tone: 'urgent', difficulty: 'HARD', goal: 'repérer l’adresse du site', language: 'English' });
    const lines = out.split('\n');
    expect(lines[0]).toBe(base.description);
    expect(lines[1]).toBe('Service imité : Le portail RH.');
    expect(lines[2]).toContain('champs de connexion');
    expect(lines[3]).toContain('bandeau d’information');
    expect(lines[4]).toContain('Ton urgent');
    expect(lines[5]).toContain('difficile');
    expect(lines[6]).toBe('Objectif pédagogique : repérer l’adresse du site.');
    expect(lines[7]).toBe('Rédige la page en English.');
  });
  it('only offers elements the generator can build, and every suggestion uses known ones', () => {
    expect(PAGE_ELEMENTS.map((e) => e.id).sort()).toEqual(['code', 'login', 'notice', 'sso']);
    const known = new Set(PAGE_ELEMENTS.map((e) => e.id));
    for (const s of PAGE_SUGGESTIONS) { expect(s.elements.every((e) => known.has(e))).toBe(true); expect(s.text.length).toBeLessThan(400); }
  });
  it('never exceeds what the server accepts, cutting the description and keeping the lines', () => {
    const out = composePageBrief({ ...base, description: 'x'.repeat(5000), elements: ['login'], goal: 'objectif' });
    expect(out.length).toBeLessThanOrEqual(BRIEF_MAX);
    expect(out).toContain('Objectif pédagogique : objectif.');
  });
});

describe('looks', () => {
  it('frames the draft and colours the buttons with the accent, without touching the content', () => {
    const before = draft();
    const out = applyLook(before, 'card', '#0d9488');
    expect(out.designTokens).toMatchObject({ cardBackgroundColor: '#ffffff', verticalAlign: 'center', contentWidth: 440, primaryColor: '#0d9488' });
    const button = out.blocks.find((b) => b.type === 'BUTTON');
    expect(button?.type === 'BUTTON' && button.props.backgroundColor).toBe('#0d9488');
    expect(out.blocks.map((b) => (b.props as { text?: string }).text)).toEqual(before.blocks.map((b) => (b.props as { text?: string }).text));
    expect(before.designTokens.cardBackgroundColor).toBeNull();
  });
  it('aligns text with the look and clears a gradient the next look does not use', () => {
    const soft = applyLook(draft(), 'soft', '#2563eb');
    expect(soft.designTokens.backgroundGradient).toBeTruthy();
    const plain = applyLook(soft, 'plain', '#2563eb');
    expect(plain.designTokens.backgroundGradient).toBeNull();
    const heading = plain.blocks[0];
    expect(heading.type === 'HEADING' && heading.props.align).toBe('left');
    expect(LOOKS.map((l) => l.id)).toEqual(['card', 'plain', 'portal', 'soft']);
  });
  it('keeps button text readable on any accent', () => {
    expect(readableOn('#ffffff')).toBe('#0f172a');
    expect(readableOn('#fde047')).toBe('#0f172a');
    expect(readableOn('#0f172a')).toBe('#ffffff');
    expect(readableOn('#2563eb')).toBe('#ffffff');
    expect(readableOn('not-a-colour')).toBe('#ffffff');
  });
  it('starts from the colour the generator chose when it is usable', () => {
    expect(draftAccent(draft())).toBe('#0f4c81');
    const bad = draft(); bad.designTokens.primaryColor = 'blue';
    expect(draftAccent(bad)).toBe('#2563eb');
  });
  it('lists what the draft is made of, in order', () => {
    const s = draftStructure(draft());
    expect(s.map((x) => x.type)).toEqual(['HEADING', 'TEXT', 'BUTTON']);
    expect(s[0].text).toBe('Titre');
    const withSpacer = { ...draft(), blocks: [createLeafBlock('HEADING', '#2563eb'), createLeafBlock('SPACER', '#2563eb'), createLeafBlock('BUTTON', '#2563eb')] };
    expect(draftStructure(withSpacer).map((x) => x.type)).toEqual(['HEADING', 'BUTTON']);
  });
});
