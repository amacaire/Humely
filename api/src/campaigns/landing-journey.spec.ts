import { changeWordFor, journeyScriptTag } from './landing-journey';

describe('journeyScriptTag', () => {
  it('is a plain external script with a version, its role and the way back', () => {
    const tag = journeyScriptTag({ apiUrl: 'https://api.exemple.fr/', version: 'abc', role: 'second', backUrl: 'https://api.exemple.fr/p/tok', language: 'en' });
    expect(tag).toContain('src="https://api.exemple.fr/p/_assets/landing-journey.js?v=abc"');
    expect(tag).toContain('data-role="second"');
    expect(tag).toContain('data-change="Change"');
    expect(tag).toContain('data-back-url="https://api.exemple.fr/p/tok"');
    expect(tag).not.toContain('defer');
  });
  it('omits the way back when there is none (the first page)', () => {
    expect(journeyScriptTag({ apiUrl: 'https://a.fr', version: 'v', role: 'first' })).not.toContain('data-back-url');
  });
  it('speaks French when the language is unknown', () => {
    expect(changeWordFor('xx')).toBe('Changer');
    expect(changeWordFor(undefined)).toBe('Changer');
    expect(changeWordFor('de')).toBe('Ändern');
  });
  it('cannot be broken out of by a hostile address', () => {
    const tag = journeyScriptTag({ apiUrl: 'https://a.fr/"><img src=x onerror=alert(1)>', version: 'v', role: 'first' });
    expect(tag).not.toContain('<img');
  });
});
