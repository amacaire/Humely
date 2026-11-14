import { describe, expect, it } from 'vitest';
import {
  DATA_STATE_TEXT, STALE_AFTER_DAYS, filterByState, itemPresence, levelSegments, rateBasis, staleDays,
  addIds, canApply, cellText, changeText, dueText, filterSubscriptions, groupLibrary, isPaletteShortcut, itemKey, moveActive, outcomeLabel, overLimit, paletteEntries, pushLineText, reachLine,
  removeIds, selectionLabel, selectionState, sortReportRows, sortResults, toggleId,
  type BulkRun, type QuickClient, type QuickResponse, type ReportRow, type SubscriptionRow,
} from './portfolio-tools';

const result = (outcome: 'OK' | 'SKIPPED' | 'REFUSED' | 'FAILED', name: string) => ({ organizationId: name, organizationName: name, outcome, message: '' });
const run = (over: Partial<BulkRun> = {}): BulkRun => ({ batchId: 'b', action: 'INVITE', dryRun: true, headline: '', summary: { total: 1, ok: 1, skipped: 0, refused: 0, failed: 0 }, results: [], ...over });

describe('grouped actions', () => {
  it('words a preview in the conditional and a real run in the past', () => {
    expect(outcomeLabel('OK', true)).toBe('Sera fait');
    expect(outcomeLabel('OK', false)).toBe('Fait');
    expect(outcomeLabel('REFUSED', true)).toBe('Refusé');
    expect(outcomeLabel('SKIPPED', false)).toBe('Rien à faire');
    expect(outcomeLabel('FAILED', false)).toBe('Erreur');
  });
  it('puts the problems first, keeping the order inside each group', () => {
    const sorted = sortResults([result('OK', 'a'), result('SKIPPED', 'b'), result('REFUSED', 'c'), result('OK', 'd'), result('FAILED', 'e'), result('REFUSED', 'f')]);
    expect(sorted.map((r) => r.organizationName)).toEqual(['e', 'c', 'f', 'a', 'd', 'b']);
  });
  it('offers to apply only a preview that would do something', () => {
    expect(canApply(run())).toBe(true);
    expect(canApply(run({ summary: { total: 2, ok: 0, skipped: 1, refused: 1, failed: 0 } }))).toBe(false);
    expect(canApply(run({ dryRun: false }))).toBe(false);
    expect(canApply(null)).toBe(false);
  });
});

describe('a selection of clients', () => {
  it('toggles, adds and removes without touching the original', () => {
    const base = new Set(['a']);
    expect([...toggleId(base, 'b')]).toEqual(['a', 'b']);
    expect([...toggleId(base, 'a')]).toEqual([]);
    expect([...base]).toEqual(['a']);
    expect([...addIds(base, ['a', 'b', 'c'])]).toEqual(['a', 'b', 'c']);
    expect([...removeIds(new Set(['a', 'b', 'c']), ['b', 'x'])]).toEqual(['a', 'c']);
  });
  it('tells none / some / all of a page for a tri-state checkbox', () => {
    expect(selectionState(new Set(), ['a', 'b'])).toBe('none');
    expect(selectionState(new Set(['a']), ['a', 'b'])).toBe('some');
    expect(selectionState(new Set(['a', 'b', 'z']), ['a', 'b'])).toBe('all');
    expect(selectionState(new Set(['a']), [])).toBe('none');
  });
  it('words the count and the limit', () => {
    expect(selectionLabel(0)).toBe('Aucune organisation sélectionnée');
    expect(selectionLabel(1)).toBe('1 organisation sélectionnée');
    expect(selectionLabel(12)).toBe('12 organisations sélectionnées');
    expect(overLimit(200)).toBe(false);
    expect(overLimit(201)).toBe(true);
  });
});

describe('team matrix wording', () => {
  it('states a reach in words, capitalised, and says when there is none', () => {
    expect(reachLine({ total: 6, OWNER: 2, ADMIN: 3, ANALYST: 1 })).toBe('Propriétaire sur 2, administrateur sur 3, analyste sur 1');
    expect(reachLine({ total: 1, OWNER: 0, ADMIN: 0, ANALYST: 1 })).toBe('Analyste sur 1');
    expect(reachLine({ total: 0, OWNER: 0, ADMIN: 0, ANALYST: 0 })).toBe('Aucun accès');
  });
  it('shows a cell: short for the eye, full for a screen reader; a custom role is named', () => {
    expect(cellText(undefined)).toEqual({ short: '—', full: 'Aucun accès' });
    expect(cellText({ role: 'ADMIN', customRoleName: null })).toEqual({ short: 'Admin', full: 'Admin' });
    expect(cellText({ role: 'ANALYST', customRoleName: 'Lecture seule' }).full).toBe('Lecture seule (profil analyste)');
  });
});

const row = (over: Partial<ReportRow>): ReportRow => ({ organizationId: 'x', name: 'X', status: 'ACTIVE', commercialStatus: null, subscription: null, employees: 10, score: null, level: null, trend: null, change30d: null, change90d: null, clickRate: null, reportRate: null, trainingRate: null, coverage: null, calculatedOn: null, dataState: 'NONE', counts: null, population: null, measured: null, ...over });

describe('consolidated report', () => {
  it('says a fall in the score is good news (lower is better) — in words, not by the sign alone', () => {
    expect(changeText(-6)).toEqual({ text: '−6 pts (mieux)', tone: 'good' });
    expect(changeText(5)).toEqual({ text: '+5 pts (moins bien)', tone: 'bad' });
    expect(changeText(0)).toEqual({ text: 'stable', tone: 'flat' });
    expect(changeText(null)).toEqual({ text: '—', tone: 'none' });
  });
  it('sorts by a figure; a client without one is always last, in both directions', () => {
    const rows = [row({ name: 'A', score: 40 }), row({ name: 'B', score: null }), row({ name: 'C', score: 70 })];
    expect(sortReportRows(rows, 'score', 'desc').map((r) => r.name)).toEqual(['C', 'A', 'B']);
    expect(sortReportRows(rows, 'score', 'asc').map((r) => r.name)).toEqual(['A', 'C', 'B']);
    expect(sortReportRows(rows, 'name', 'desc').map((r) => r.name)).toEqual(['C', 'B', 'A']);
    expect(rows.map((r) => r.name)).toEqual(['A', 'B', 'C']);
  });
});

const sub = (over: Partial<SubscriptionRow>): SubscriptionRow => ({ id: 'x', name: 'X', status: 'ACTIVE', role: 'OWNER', state: 'SUBSCRIBED', plan: 'pro', billing: 'monthly', nextDate: null, daysLeft: null, canManageBilling: true, tags: [], commercialStatus: null, employees: 10, members: 2, ...over });

describe('subscriptions', () => {
  it('tells when the next date falls', () => {
    expect(dueText(0)).toBe('aujourd’hui');
    expect(dueText(1)).toBe('demain');
    expect(dueText(10)).toBe('dans 10 jours');
    expect(dueText(-1)).toBe('hier');
    expect(dueText(-5)).toBe('il y a 5 jours');
    expect(dueText(null)).toBe('—');
  });
  it('filters renewals within 30 days, trials, late payments and ended trials', () => {
    const rows = [sub({ id: 'a', daysLeft: 10 }), sub({ id: 'b', daysLeft: 45 }), sub({ id: 'c', state: 'TRIAL' }), sub({ id: 'd', state: 'TRIAL_ENDING' }), sub({ id: 'e', state: 'PAYMENT_LATE', daysLeft: -2 }), sub({ id: 'f', state: 'TRIAL_ENDED' })];
    expect(filterSubscriptions(rows, 'RENEWING').map((r) => r.id)).toEqual(['a']);
    expect(filterSubscriptions(rows, 'TRIAL').map((r) => r.id)).toEqual(['c', 'd']);
    expect(filterSubscriptions(rows, 'LATE').map((r) => r.id)).toEqual(['e']);
    expect(filterSubscriptions(rows, 'ENDED').map((r) => r.id)).toEqual(['f']);
    expect(filterSubscriptions(rows, 'ALL')).toHaveLength(6);
  });
});

describe('library', () => {
  const items = [
    { type: 'COURSE', id: '1', name: 'Zeta', category: 'x', available: true, pushedTo: 0 },
    { type: 'SCENARIO', id: '2', name: 'Beta', category: 'x', available: true, pushedTo: 2 },
    { type: 'SCENARIO', id: '3', name: 'alpha', category: 'x', available: true, pushedTo: 0 },
  ] as const;
  it('groups by type in a fixed order, sorted by name, without empty groups', () => {
    const groups = groupLibrary([...items]);
    expect(groups.map((g) => g.type)).toEqual(['SCENARIO', 'COURSE']);
    expect(groups[0].items.map((i) => i.name)).toEqual(['alpha', 'Beta']);
  });
  it('keys an item by type and id (two types may share an id)', () => expect(itemKey({ type: 'COURSE', id: 'a' })).not.toBe(itemKey({ type: 'SCENARIO', id: 'a' })));
  it('words each line of a push', () => {
    expect(pushLineText({ type: 'COURSE', name: 'C', status: 'WOULD_COPY' })).toBe('Formation « C » — sera copié');
    expect(pushLineText({ type: 'PAGE_TEMPLATE', name: 'P', status: 'ALREADY' })).toBe('Page « P » — déjà présent (non écrasé)');
    expect(pushLineText({ type: 'SCENARIO', name: 'S', status: 'REFUSED', message: 'Pas de droit.' })).toBe('Scénario « S » — refusé : Pas de droit.');
  });
});

const qc = (id: string, name: string, over: Partial<QuickClient> = {}): QuickClient => ({ id, name, logoUrl: null, status: 'ACTIVE', role: 'OWNER', favorite: false, lastAccessedAt: null, ...over });
const PAGES = [{ label: 'Tableau de bord', href: '/dashboard', keywords: 'accueil' }, { label: 'Équipe du cabinet', href: '/organizations/team', keywords: 'collaborateurs matrice' }];

describe('command palette', () => {
  const quick: QuickResponse = { total: 9, favorites: [qc('1', 'Pinned', { favorite: true })], recent: [qc('1', 'Pinned'), qc('2', 'Recent')], results: [qc('3', 'Résultat'), qc('4', 'Autre', { status: 'SUSPENDED' })] };
  it('with nothing typed: pinned, then recent (without repeating a pin), then pages', () => {
    const entries = paletteEntries('', quick, PAGES);
    expect(entries.map((e) => `${e.hint}:${e.label}`)).toEqual(['Épinglé:Pinned', 'Récent:Recent', 'Page:Tableau de bord', 'Page:Équipe du cabinet']);
  });
  it('with something typed: the matching clients first, then the pages that match', () => {
    const entries = paletteEntries('equipe', quick, PAGES);
    expect(entries.map((e) => e.label)).toEqual(['Résultat', 'Autre', 'Équipe du cabinet']);
    expect(entries[1].hint).toBe('Client suspendu');
  });
  it('matches a page on its keywords, accents and case aside', () => expect(paletteEntries('COLLABORATEURS', undefined, PAGES).map((e) => e.label)).toEqual(['Équipe du cabinet']));
  it('is safe without any answer yet', () => expect(paletteEntries('', undefined, PAGES)).toHaveLength(2));
  it('moves the active entry around the list, safely', () => {
    expect(moveActive(0, -1, 3)).toBe(2);
    expect(moveActive(2, 1, 3)).toBe(0);
    expect(moveActive(1, 1, 3)).toBe(2);
    expect(moveActive(0, 1, 0)).toBe(0);
  });
  it('recognises Ctrl+K and ⌘K, and nothing else', () => {
    const e = (over: Partial<Parameters<typeof isPaletteShortcut>[0]>) => ({ key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...over });
    expect(isPaletteShortcut(e({ ctrlKey: true }))).toBe(true);
    expect(isPaletteShortcut(e({ metaKey: true, key: 'K' }))).toBe(true);
    expect(isPaletteShortcut(e({}))).toBe(false);
    expect(isPaletteShortcut(e({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isPaletteShortcut(e({ ctrlKey: true, altKey: true }))).toBe(false);
    expect(isPaletteShortcut(e({ ctrlKey: true, key: 'j' }))).toBe(false);
    // Chrome's autofill/autocomplete fires a keydown with no `key` at all: not a shortcut, and not a crash.
    expect(isPaletteShortcut(e({ ctrlKey: true, key: undefined }))).toBe(false);
    expect(isPaletteShortcut({ ctrlKey: false, metaKey: false, altKey: false, shiftKey: false })).toBe(false);
  });
});


describe('reading the state of a client\'s data', () => {
  it('says what each state means — and that insufficient data is not zero risk', () => {
    expect(DATA_STATE_TEXT.INSUFFICIENT.hint).toContain('Ce n’est pas un risque nul');
    expect(DATA_STATE_TEXT.NONE.label).toBe('Jamais calculé');
    expect(Object.keys(DATA_STATE_TEXT)).toHaveLength(4);
  });
  it('flags a calculation older than two weeks, and nothing before', () => {
    const now = new Date('2026-11-20T10:00:00Z');
    expect(staleDays('2026-11-10', now)).toBeNull();
    expect(staleDays('2026-11-06', now)).toBeNull();
    expect(staleDays('2026-11-05', now)).toBe(15);
    expect(staleDays(null, now)).toBeNull();
    expect(STALE_AFTER_DAYS).toBe(14);
  });
  it('shows the counts behind a rate', () => expect(rateBasis(1234, 5000, 'messages')).toMatch(/^1\s?234 \/ 5\s?000 messages$/));
  it('puts every client in exactly one segment of the risk bar, the unmeasured apart', () => {
    const segs = levelSegments({ byLevel: { LOW: 3, VERY_HIGH: 1 }, insufficient: 2, masked: 1, none: 4 });
    expect(segs.map((s) => s.count)).toEqual([0, 3, 0, 0, 1, 7]);
    expect(segs[5].label).toBe('Sans mesure exploitable');
  });
  it('filters by data state; no state = all', () => {
    const rows = [row({ organizationId: 'a', dataState: 'MEASURED' }), row({ organizationId: 'b', dataState: 'NONE' }), row({ organizationId: 'c', dataState: 'MASKED' })];
    expect(filterByState(rows, []).map((r) => r.organizationId)).toEqual(['a', 'b', 'c']);
    expect(filterByState(rows, ['NONE', 'MASKED']).map((r) => r.organizationId)).toEqual(['b', 'c']);
  });
});

describe('library distribution', () => {
  const client = (id: string) => ({ id, name: id.toUpperCase(), status: 'ACTIVE' as const, canCreate: true });
  const distribution = { clients: [client('a'), client('b'), client('c')], items: [{ type: 'COURSE' as const, id: 'x', presentIn: ['a', 'c'] }] };
  it('splits the scope into where the copy went and where it did not', () => {
    const p = itemPresence({ type: 'COURSE', id: 'x' }, distribution)!;
    expect(p.present.map((c) => c.id)).toEqual(['a', 'c']);
    expect(p.missing.map((c) => c.id)).toEqual(['b']);
    expect(p.total).toBe(3);
  });
  it('an item never pushed is "0 of N", not unknown', () => {
    const p = itemPresence({ type: 'SCENARIO', id: 'y' }, distribution)!;
    expect(p.present).toEqual([]);
    expect(p.missing).toHaveLength(3);
  });
  it('is unknown (null) until the distribution is loaded', () => {
    expect(itemPresence({ type: 'COURSE', id: 'x' }, undefined)).toBeNull();
  });
  it('does not confuse two items of different types sharing an id', () => {
    expect(itemPresence({ type: 'SCENARIO', id: 'x' }, distribution)!.present).toEqual([]);
  });
});
