import { journeyWarnings, nextPageProblem, type LinkTarget } from './page-journey';

const target = (over: Partial<LinkTarget> = {}): LinkTarget => ({ id: 'b', organizationId: null, isActive: true, nextPageTemplateId: null, ...over });

describe('nextPageProblem', () => {
  it('allows an active system page with no next page of its own', () => {
    expect(nextPageProblem('a', target(), false)).toBeNull();
  });
  it('refuses a missing target, itself, an organisation page and an inactive page', () => {
    expect(nextPageProblem('a', null, false)).toMatch(/introuvable/);
    expect(nextPageProblem('b', target(), false)).toMatch(/sa propre page suivante/);
    expect(nextPageProblem('a', target({ organizationId: 'org' }), false)).toMatch(/page système/);
    expect(nextPageProblem('a', target({ isActive: false }), false)).toMatch(/inactive/);
  });
  it('keeps a journey to two pages, whichever end would make it three', () => {
    expect(nextPageProblem('a', target({ nextPageTemplateId: 'c' }), false)).toMatch(/deux pages au plus/);
    expect(nextPageProblem('a', target(), true)).toMatch(/deux pages au plus/);
  });
});

describe('journeyWarnings', () => {
  const email = '<form><input type="email"/><button>Suivant</button></form>';
  const pwd = '<form><input type="password"/><button>Valider</button></form>';
  it('says nothing for an e-mail page followed by a password page', () => {
    expect(journeyWarnings({ body: email }, { body: pwd })).toEqual([]);
  });
  it('warns about a first page that asks for a password, has no field, or a second page without a password field', () => {
    expect(journeyWarnings({ body: pwd }, { body: pwd }).some((w) => /première page contient un champ de mot de passe/.test(w))).toBe(true);
    expect(journeyWarnings({ body: '<p>x</p>' }, { body: pwd }).some((w) => /pas de champ de saisie/.test(w))).toBe(true);
    expect(journeyWarnings({ body: email }, { body: email })).toEqual(['La deuxième page n’a pas de champ de mot de passe.']);
  });
});
