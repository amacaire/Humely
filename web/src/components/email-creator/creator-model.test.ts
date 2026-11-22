import { describe, expect, it } from 'vitest';
import { aiErrorMessage, BRIEF_MAX, composeBrief, describedEnough, DESCRIPTION_MAX, DIFFICULTIES, guidedLines, SUGGESTIONS, TONES, variablesOf, type BriefInput } from './creator-model';

const base: BriefInput = { description: 'Un faux e-mail de la DSI qui demande de réinitialiser son mot de passe.', sender: '', tone: null, difficulty: null, goal: '', language: null };

describe('composeBrief — the guided choices become the plain brief the generator understands', () => {
  it('sends the description as it is when nothing else is chosen (no change for a person who ignores the options)', () => expect(composeBrief(base)).toBe(base.description));
  it('adds one plain line per choice made, after the description', () => {
    const brief = composeBrief({ ...base, sender: 'Service informatique', tone: 'urgent', difficulty: 'HARD', goal: 'Vérifier l’adresse de l’expéditeur.', language: 'English' });
    const lines = brief.split('\n');
    expect(lines[0]).toBe(base.description);
    expect(lines).toContain('Expéditeur imité : Service informatique.');
    expect(lines).toContain(TONES[1].line);
    expect(lines).toContain(DIFFICULTIES[2].line);
    expect(lines).toContain('Objectif pédagogique : Vérifier l’adresse de l’expéditeur.');
    expect(lines).toContain('Rédige le message en English.');
  });
  it('skips what is empty or blank', () => expect(guidedLines({ ...base, sender: '   ', goal: '' })).toEqual([]));
  it('never exceeds what the server accepts, and cuts the description rather than the choices', () => {
    const input: BriefInput = { ...base, description: 'x'.repeat(5000), sender: 'ACME', tone: 'friendly', difficulty: 'MEDIUM', goal: 'y'.repeat(160), language: 'Deutsch' };
    const brief = composeBrief(input);
    expect(brief.length).toBeLessThanOrEqual(BRIEF_MAX);
    expect(brief).toContain('Expéditeur imité : ACME.');
    expect(brief).toContain(TONES[2].line);
  });
  it('keeps the free description inside its own budget, with room for every guided line', () => {
    const all: BriefInput = { description: 'x'.repeat(DESCRIPTION_MAX), sender: 's'.repeat(80), tone: 'urgent', difficulty: 'HARD', goal: 'g'.repeat(160), language: 'Nederlands' };
    const brief = composeBrief(all);
    expect(brief.length).toBeLessThanOrEqual(BRIEF_MAX);
    expect(brief.startsWith('x'.repeat(DESCRIPTION_MAX))).toBe(true);
  });
  it('does not double the final dot', () => expect(composeBrief({ ...base, sender: 'RH.' })).toContain('Expéditeur imité : RH.'));
});

describe('suggestions and descriptions', () => {
  it('offers starting points that fit the limits and carry a category', () => {
    expect(SUGGESTIONS.length).toBeGreaterThanOrEqual(6);
    for (const s of SUGGESTIONS) { expect(s.text.length).toBeLessThan(DESCRIPTION_MAX); expect(s.category).toBeTruthy(); expect(describedEnough(s.text)).toBe(true); }
    expect(new Set(SUGGESTIONS.map((s) => s.id)).size).toBe(SUGGESTIONS.length);
  });
  it('asks for more than one word', () => { expect(describedEnough('mot')).toBe(false); expect(describedEnough('un faux e-mail')).toBe(true); expect(describedEnough('  ')).toBe(false); });
});

describe('variablesOf', () => {
  const known = [{ token: 'first_name', label: 'Prénom' }, { token: 'link', label: 'Lien' }];
  it('lists the known variables a draft uses, once each, and the unknown ones apart', () => {
    const blocks = { blocks: [{ type: 'TEXT', text: 'Bonjour {{first_name}}, {{ first_name }}' }, { type: 'BUTTON', href: '{{link}}' }, { type: 'TEXT', text: '{{invented}}' }] };
    expect(variablesOf(blocks, known)).toEqual({ used: [{ token: 'first_name', label: 'Prénom' }, { token: 'link', label: 'Lien' }], unknown: ['invented'] });
  });
  it('handles a document without variables', () => expect(variablesOf({ blocks: [] }, known)).toEqual({ used: [], unknown: [] }));
});

describe('aiErrorMessage', () => {
  it('turns the known codes into words and offers the manual way', () => {
    expect(aiErrorMessage({ code: 'AI_ASSISTANT_DISABLED' })).toMatchObject({ manual: true, title: 'L’assistant IA est désactivé' });
    expect(aiErrorMessage({ status: 429, message: 'Quota atteint.' })).toMatchObject({ manual: true, text: 'Quota atteint.' });
  });
  it('keeps the server message for anything else and lets the person retry', () => expect(aiErrorMessage({ status: 500, message: 'Indisponible.' })).toEqual({ title: 'La génération n’a pas abouti', text: 'Indisponible.', manual: false }));
});
