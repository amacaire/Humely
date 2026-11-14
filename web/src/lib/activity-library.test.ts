import { describe, expect, it } from 'vitest';
import { formProblems, initialValues, kindsOf, valueProblem, type ActivityParameter, type ActivityTemplate } from './activity-library';

const text: ActivityParameter = { key: 'domaine', label: 'Domaine', hint: '', kind: 'text', defaultValue: 'entreprise-groupe', maxLength: 10 };
const person: ActivityParameter = { key: 'dirigeant', label: 'Dirigeant', hint: '', kind: 'person', defaultValue: 'Alexandre Petit', maxLength: 60 };

describe('valueProblem', () => {
  it('accepts a good value', () => {
    expect(valueProblem(text, 'acme')).toBeNull();
    expect(valueProblem(person, 'Marc Durand')).toBeNull();
  });
  it('refuses an empty value, however many spaces or braces', () => {
    expect(valueProblem(text, '')).toBe('Indiquez une valeur.');
    expect(valueProblem(text, '  {{ }} ')).toBe('Indiquez une valeur.');
  });
  it('refuses a value past its length, counted after cleaning', () => {
    expect(valueProblem(text, 'x'.repeat(11))).toBe('10 caractères au plus.');
    expect(valueProblem(text, '<b>x</b>'.repeat(2))).toBeNull();
  });
  it('wants a first and a last name for a person', () => {
    expect(valueProblem(person, 'Marc')).toBe('Indiquez le prénom et le nom.');
  });
});

describe('formProblems and initialValues', () => {
  it('starts from the defaults, which are valid', () => {
    const values = initialValues([text, person]);
    expect(values).toEqual({ domaine: 'entreprise-groupe', dirigeant: 'Alexandre Petit' });
    expect(formProblems([{ ...text, maxLength: 40 }, person], values)).toEqual({});
  });
  it('reports each field that has a problem', () => {
    expect(formProblems([text, person], { domaine: '', dirigeant: 'Marc' })).toEqual({ domaine: 'Indiquez une valeur.', dirigeant: 'Indiquez le prénom et le nom.' });
  });
});

describe('kindsOf', () => {
  it('lists the kinds present once, in the library\'s own order', () => {
    const t = (kind: string) => ({ kind }) as ActivityTemplate;
    expect(kindsOf([t('PASSWORD_SIMULATOR'), t('EMAIL_HOTSPOT'), t('PASSWORD_SIMULATOR'), t('SCENARIO')])).toEqual(['EMAIL_HOTSPOT', 'SCENARIO', 'PASSWORD_SIMULATOR']);
  });
});
