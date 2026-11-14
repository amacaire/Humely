import { describe, expect, it } from 'vitest';
import { blankParameter, bodyFromDraft, draftFromTemplate, draftProblems, keyFromLabel, type TemplateDraft } from './activity-template-form';

const draft = (over: Partial<TemplateDraft> = {}): TemplateDraft => ({ title: 'Fraude', description: 'd', objective: 'o', category: 'Phishing', difficulty: 'BEGINNER', durationMinutes: '5', parameters: [], ...over });

describe('keyFromLabel', () => {
  it('makes a lower-case key without accents or spaces', () => {
    expect(keyFromLabel('Nom du dirigeant', new Set())).toBe('nom_du_dirigeant');
    expect(keyFromLabel('Société élue', new Set())).toBe('societe_elue');
  });
  it('starts with a letter, and falls back when there is nothing usable', () => {
    expect(keyFromLabel('3 mots', new Set())).toBe('p_3_mots');
    expect(keyFromLabel('???', new Set())).toBe('parametre');
  });
  it('stays unique among the keys already taken', () => {
    expect(keyFromLabel('Nom', new Set(['nom']))).toBe('nom_2');
    expect(keyFromLabel('Nom', new Set(['nom', 'nom_2']))).toBe('nom_3');
  });
  it('is at most 30 characters, the server\'s limit', () => {
    expect(keyFromLabel('x'.repeat(80), new Set(['x'.repeat(24)])).length).toBeLessThanOrEqual(30);
  });
});

describe('draftProblems', () => {
  it('has nothing to say about a complete form', () => {
    expect(draftProblems(draft())).toEqual([]);
    expect(draftProblems(draft({ parameters: [{ ...blankParameter(), label: 'Nom', defaultValue: 'Alexandre Petit' }] }))).toEqual([]);
  });
  it('asks for a name, and for each parameter a label and the text it replaces', () => {
    expect(draftProblems(draft({ title: ' ' }))).toEqual(['Donnez un nom au modèle.']);
    const problems = draftProblems(draft({ parameters: [blankParameter()] }));
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/libellé/);
  });
  it('flags an incomplete derived form and an absurd duration', () => {
    expect(draftProblems(draft({ parameters: [{ ...blankParameter(), label: 'N', defaultValue: 'Alexandre', aliases: [{ literal: 'a', pattern: '' }] }] }))[0]).toMatch(/forme dérivée/);
    expect(draftProblems(draft({ durationMinutes: '900' }))).toEqual(['La durée doit être comprise entre 1 et 480 minutes.']);
    expect(draftProblems(draft({ durationMinutes: '' }))).toEqual([]);
  });
});

describe('bodyFromDraft', () => {
  it('trims, numbers the duration, and gives each parameter a unique key', () => {
    const body = bodyFromDraft(draft({ title: ' Fraude ', durationMinutes: '', parameters: [{ ...blankParameter(), label: 'Nom', defaultValue: ' Alexandre Petit ', kind: 'person', maxLength: '40' }, { ...blankParameter(), label: 'Nom', defaultValue: 'acme' }] }));
    expect(body.title).toBe('Fraude');
    expect(body.durationMinutes).toBeNull();
    expect(body.parameters.map((p) => p.key)).toEqual(['nom', 'nom_2']);
    expect(body.parameters[0]).toMatchObject({ defaultValue: 'Alexandre Petit', maxLength: 40, kind: 'person' });
  });
});

describe('draftFromTemplate', () => {
  it('turns a stored template back into editable fields, and back again unchanged', () => {
    const template = { title: 'T', description: 'd', objective: 'o', category: 'Phishing', difficulty: 'INTERMEDIATE' as const, durationMinutes: 4, parameters: [{ key: 'dirigeant', label: 'Dirigeant', hint: 'aide', kind: 'person' as const, defaultValue: 'Alexandre Petit', maxLength: 60, aliases: [{ literal: 'a.petit', pattern: '{initial:lower}.{last:ascii:lower}' }] }] };
    const again = bodyFromDraft(draftFromTemplate(template));
    expect(again.parameters).toEqual([{ key: 'dirigeant', label: 'Dirigeant', hint: 'aide', kind: 'person', defaultValue: 'Alexandre Petit', maxLength: 60, aliases: [{ literal: 'a.petit', pattern: '{initial:lower}.{last:ascii:lower}' }] }]);
    expect(again.durationMinutes).toBe(4);
  });
});
