import { describe, expect, it } from 'vitest';
import type { BehaviorCard, GroupRow } from './risk';
import { DEFAULT_GROUPS_QUERY, FILTER_MIN_GROUPS, PAGE_SIZE, behaviorFocus, coverageReading, evolutionSentence, extremeOfGroup, filterChoices, filterGroups, focusOf, groupsQueryToSearch, hasActiveFilters, headline, initialRows, moreRows, namesText, parseGroupsQuery, reportingReading, scopedAction, sharedText, sortComparable, splitGroups, summarize, withheldReason } from './risk-groups';

const WORK_ON = { key: 'report', label: 'Signaler les menaces', band: 'REINFORCE' } as const;
const group = (name: string, maturity: number | null, extra: Partial<GroupRow> = {}): GroupRow => ({
  groupId: name,
  name,
  users: 5,
  measured: maturity === null ? null : 5,
  suppressed: maturity === null,
  suppressedReason: maturity === null ? 'TOO_FEW' : null,
  maturity,
  band: maturity === null ? 'NOT_MEASURED' : maturity >= 75 ? 'SOLID' : maturity >= 50 ? 'PRACTICE' : 'REINFORCE',
  score: maturity === null ? null : 100 - maturity,
  riskLevel: null,
  trend: 'INSUFFICIENT_DATA',
  evolution: 'INSUFFICIENT_DATA',
  confidence: null,
  clickRate: null,
  reportingRate: maturity === null ? null : 10,
  coverage: maturity === null ? null : 80,
  workOn: maturity === null ? null : { ...WORK_ON },
  ...extra,
});

const rows = [group('Finance', 68), group('IT', 65, { coverage: 60, measured: 3, reportingRate: null }), group('Direction', 59, { reportingRate: 0 }), group('Alexis', null)];

describe('splitGroups', () => {
  it('keeps hidden groups apart, whatever their position', () => {
    const { comparable, withheld } = splitGroups(rows);
    expect(comparable.map((g) => g.name)).toEqual(['Finance', 'IT', 'Direction']);
    expect(withheld.map((g) => g.name)).toEqual(['Alexis']);
  });

  it('withholds a visible group that carries no maturity rather than drawing an empty bar', () => {
    expect(splitGroups([group('X', 60, { maturity: null })]).withheld).toHaveLength(1);
  });
});

describe('sortComparable', () => {
  const { comparable } = splitGroups(rows);
  it('puts the lowest maturity first', () => expect(sortComparable(comparable, 'maturity').map((g) => g.name)).toEqual(['Direction', 'IT', 'Finance']));
  it('sorts by coverage, weakest first', () => expect(sortComparable(comparable, 'coverage')[0].name).toBe('IT'));
  it('puts a missing reporting rate LAST, never first as if it were 0', () => {
    const sorted = sortComparable(comparable, 'reporting').map((g) => g.name);
    expect(sorted[0]).toBe('Direction');
    expect(sorted[sorted.length - 1]).toBe('IT');
  });
  it('sorts by name in French order and does not mutate its input', () => {
    const before = comparable.map((g) => g.name);
    expect(sortComparable(comparable, 'name').map((g) => g.name)).toEqual(['Direction', 'Finance', 'IT']);
    expect(comparable.map((g) => g.name)).toEqual(before);
  });
});

describe('summarize', () => {
  it('names the lowest and the highest and the gap between them', () => {
    const s = summarize(rows);
    expect(s.comparable).toBe(3);
    expect(s.withheld).toBe(1);
    expect(s.lowest).toMatchObject({ names: ['Direction'], value: 59 });
    expect(s.highest).toMatchObject({ names: ['Finance'], value: 68 });
    expect(s.spread).toBe(9);
    expect(s.evolution.INSUFFICIENT_DATA).toBe(3);
  });

  it('ranks nobody with a single comparable group', () => {
    const s = summarize([group('A', 60), group('B', null)]);
    expect(s.lowest).toBeNull();
    expect(s.highest).toBeNull();
    expect(s.spread).toBeNull();
  });

  it('ranks nobody when every group sits on the same figure', () => {
    const s = summarize([group('A', 60), group('B', 60)]);
    expect(s.lowest).toBeNull();
    expect(s.spread).toBe(0);
  });

  it('gathers tied groups under one extreme', () => {
    expect(summarize([group('B', 50), group('A', 50), group('C', 70)]).lowest?.names).toEqual(['A', 'B']);
  });

  it('counts nothing for an organisation where every group is hidden', () => {
    const s = summarize([group('A', null), group('B', null)]);
    expect(s).toMatchObject({ comparable: 0, withheld: 2, lowest: null, highest: null, spread: null });
  });
});

describe('headline', () => {
  it('says what is compared and how far apart the groups are', () => {
    expect(headline(summarize(rows))).toBe('Les 3 groupes comparés sont tous à pratiquer ; 9 points séparent le plus bas du plus haut.');
  });
  it('spreads the levels when they differ', () => {
    expect(headline(summarize([group('A', 40), group('B', 60), group('C', 62), group('D', 80)]))).toBe('Parmi les 4 groupes comparés, 1 à renforcer, 2 à pratiquer, 1 solide ; 40 points séparent le plus bas du plus haut.');
  });
  it('does not invent a comparison with one group, or with none', () => {
    expect(headline(summarize([group('A', 60)]))).toBe('Un seul groupe peut être comparé pour l’instant.');
    expect(headline(summarize([group('A', null)]))).toMatch(/Aucun groupe/);
  });
});

describe('reportingReading', () => {
  it('shows 0 % as a finding and a missing rate as something else', () => {
    expect(reportingReading(0)).toMatchObject({ kind: 'zero', text: '0 %' });
    expect(reportingReading(null)).toMatchObject({ kind: 'none', text: '—' });
    expect(reportingReading(null).text).not.toContain('0');
    expect(reportingReading(43)).toMatchObject({ kind: 'value', text: '43 %' });
  });
});

describe('coverageReading', () => {
  it('distinguishes people measured from members', () => {
    expect(coverageReading({ coverage: 80, measured: 4, users: 5 })).toEqual({ percent: 80, text: '80 %', caption: '4 sur 5 mesurés' });
    expect(coverageReading({ coverage: 20, measured: 1, users: 5 }).caption).toBe('1 sur 5 mesuré');
  });
  it('never turns a missing figure into 0 %', () => {
    expect(coverageReading({ coverage: null, measured: null, users: 5 })).toMatchObject({ percent: null, text: '—' });
  });
});

describe('focusOf', () => {
  it('reads a behaviour that is already solid as « nothing to reinforce »', () => {
    expect(focusOf(group('A', 80, { workOn: { key: 'recognize', label: 'Reconnaître les leurres', band: 'SOLID' } })).kind).toBe('solid');
    expect(focusOf(group('A', 60)).kind).toBe('reinforce');
    expect(focusOf(group('A', 60, { workOn: null })).kind).toBe('none');
  });
});

describe('extremeOfGroup', () => {
  it('flags only the lowest and the highest', () => {
    const s = summarize(rows);
    const { comparable } = splitGroups(rows);
    expect(comparable.map((g) => extremeOfGroup(g, s))).toEqual(['highest', null, 'lowest']);
  });
});

describe('behaviorFocus', () => {
  const card = { key: 'report', label: 'Signaler les menaces', definition: 'd', mastery: 29, band: 'REINFORCE' } as unknown as BehaviorCard;
  const { comparable } = splitGroups(rows);
  it('gathers groups under the behaviour they share, with the organisation card', () => {
    const [entry] = behaviorFocus(comparable, [card]);
    expect(entry).toMatchObject({ key: 'report', outOf: 3, card });
    expect(entry.groups).toEqual(['Direction', 'Finance', 'IT']);
    expect(sharedText(entry)).toBe('Les 3 groupes comparés');
  });
  it('orders the behaviours by how many groups share them', () => {
    const groups = splitGroups([group('A', 60), group('B', 62), group('C', 64, { workOn: { key: 'recognize', label: 'Reconnaître les leurres', band: 'REINFORCE' } })]).comparable;
    const entries = behaviorFocus(groups, null);
    expect(entries.map((e) => e.key)).toEqual(['report', 'recognize']);
    expect(sharedText(entries[0])).toBe('2 groupes sur 3');
    expect(entries[0].card).toBeNull();
  });
  it('leaves out a group whose weakest behaviour is already solid', () => {
    const groups = splitGroups([group('A', 80, { workOn: { key: 'recognize', label: 'Reconnaître les leurres', band: 'SOLID' } })]).comparable;
    expect(behaviorFocus(groups, null)).toEqual([]);
  });
});

describe('withheldReason', () => {
  it('quotes the organisation’s own threshold and gives no figure', () => {
    expect(withheldReason({ suppressedReason: 'TOO_FEW' }, 3)).toBe('Au moins 3 personnes mesurées sont nécessaires pour afficher une analyse.');
  });
  it('explains deduction by difference without saying who or how many', () => {
    const text = withheldReason({ suppressedReason: 'COMPLEMENT' }, 3);
    expect(text).toMatch(/Non affiché/);
    expect(text).not.toMatch(/\d/);
  });
});

describe('namesText', () => {
  it('joins names the French way', () => {
    expect(namesText(['A'])).toBe('A');
    expect(namesText(['A', 'B'])).toBe('A et B');
    expect(namesText(['A', 'B', 'C'])).toBe('A, B et C');
  });
});

describe('evolutionSentence', () => {
  it('agrees the plural and leaves out what does not exist', () => {
    expect(evolutionSentence({ evolution: { IMPROVING: 2, STEADY: 2, DECLINING: 1, INSUFFICIENT_DATA: 0 } })).toBe('2 en progression, 2 stables, 1 en recul');
    expect(evolutionSentence({ evolution: { IMPROVING: 0, STEADY: 1, DECLINING: 0, INSUFFICIENT_DATA: 3 } })).toBe('1 stable, 3 pas encore comparables');
  });
});

describe('scopedAction', () => {
  const create = { label: 'Créer un programme de formation', href: '/programs?create=1&preset=report' };
  it('aims a programme at the groups that have the behaviour to work on', () => {
    const a = scopedAction(create, ['g1', 'g2']);
    expect(a).toEqual({ label: 'Créer un programme de formation pour ces 2 groupes', href: '/programs?create=1&preset=report&group=g1&group=g2', scoped: true });
    expect(scopedAction(create, ['g1']).label).toBe('Créer un programme de formation pour ce groupe');
  });
  it('leaves a link that does not understand groups exactly as the server gave it', () => {
    const other = { label: 'Voir les formations en retard', href: '/formations/reports' };
    expect(scopedAction(other, ['g1'])).toEqual({ ...other, scoped: false });
  });
  it('stays general with no group, or with more than a link can carry', () => {
    expect(scopedAction(create, []).scoped).toBe(false);
    expect(scopedAction(create, Array.from({ length: 51 }, (_, i) => `g${i}`)).scoped).toBe(false);
  });
  it('encodes an id it is given', () => {
    expect(scopedAction(create, ['a&b']).href).toContain('group=a%26b');
  });
});

describe('behaviorFocus carries the ids', () => {
  it('keeps names and ids side by side, sorted by name', () => {
    const groups = splitGroups([group('Zeta', 60), group('Alpha', 62)]).comparable;
    const [entry] = behaviorFocus(groups, null);
    expect(entry.groups).toEqual(['Alpha', 'Zeta']);
    expect(entry.groupIds).toEqual(['Alpha', 'Zeta']);
  });
});

describe('the address of a view', () => {
  const q = (s: string) => new URLSearchParams(s);
  it('keeps the plain page plain', () => expect(groupsQueryToSearch(DEFAULT_GROUPS_QUERY)).toBe(''));
  it('round-trips a view', () => {
    const query = { q: 'Lyon', band: 'REINFORCE', evolution: 'DECLINING', behavior: 'report', sort: 'coverage' } as const;
    expect(parseGroupsQuery(q(groupsQueryToSearch(query)))).toEqual(query);
  });
  it('ignores anything the page does not know', () => {
    expect(parseGroupsQuery(q('niveau=<script>&tri=hack&comportement=x&evolution=none'))).toEqual(DEFAULT_GROUPS_QUERY);
    expect(parseGroupsQuery(q(`q=${'a'.repeat(300)}`)).q).toHaveLength(80);
  });
  it('knows when a filter is on (the sort is not a filter)', () => {
    expect(hasActiveFilters({ ...DEFAULT_GROUPS_QUERY, sort: 'name' })).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_GROUPS_QUERY, q: 'a' })).toBe(true);
  });
});

describe('filterGroups', () => {
  const many = splitGroups([
    group('Magasin Lyon', 48, { evolution: 'IMPROVING' }),
    group('Atelier Nord', 60, { evolution: 'DECLINING', workOn: { key: 'recognize', label: 'Reconnaître les leurres', band: 'REINFORCE' } }),
    group('Éthique', 80, { workOn: { key: 'report', label: 'Signaler les menaces', band: 'SOLID' } }),
  ]).comparable;
  it('searches the name without caring for case or accents', () => {
    expect(filterGroups(many, { ...DEFAULT_GROUPS_QUERY, q: 'ETHIQUE' }).map((g) => g.name)).toEqual(['Éthique']);
    expect(filterGroups(many, { ...DEFAULT_GROUPS_QUERY, q: 'lyon' }).map((g) => g.name)).toEqual(['Magasin Lyon']);
  });
  it('combines the filters', () => {
    expect(filterGroups(many, { ...DEFAULT_GROUPS_QUERY, band: 'PRACTICE', evolution: 'DECLINING' }).map((g) => g.name)).toEqual(['Atelier Nord']);
    expect(filterGroups(many, { ...DEFAULT_GROUPS_QUERY, band: 'SOLID', evolution: 'DECLINING' })).toEqual([]);
  });
  it('filters by behaviour to work on, not by a behaviour that is already solid', () => {
    expect(filterGroups(many, { ...DEFAULT_GROUPS_QUERY, behavior: 'report' }).map((g) => g.name)).toEqual(['Magasin Lyon']);
  });
  it('offers only choices that exist', () => {
    const choices = filterChoices(many);
    expect(choices.bands).toEqual(['REINFORCE', 'PRACTICE', 'SOLID']);
    expect(choices.evolutions).toEqual(['IMPROVING', 'DECLINING', 'INSUFFICIENT_DATA']);
    expect(choices.behaviors.map((b) => b.key)).toEqual(['recognize', 'report']);
    expect(filterChoices(many.filter((g) => g.name === 'Éthique')).behaviors).toEqual([]);
  });
});

describe('pages of rows', () => {
  it('shows a list a little over a page whole, and pages a long one', () => {
    expect(initialRows(8)).toBe(8);
    expect(initialRows(PAGE_SIZE + 2)).toBe(PAGE_SIZE + 2);
    expect(initialRows(PAGE_SIZE + 3)).toBe(PAGE_SIZE);
    expect(initialRows(40)).toBe(PAGE_SIZE);
  });
  it('adds a page at a time, never past the end', () => {
    expect(moreRows(10, 40)).toBe(20);
    expect(moreRows(35, 40)).toBe(40);
  });
  it('offers filters only from a real volume', () => expect(FILTER_MIN_GROUPS).toBeGreaterThan(PAGE_SIZE - 3));
});
