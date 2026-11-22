import { describe, expect, it } from 'vitest';
import type { LibraryCard } from '../../lib/learning-types';
import { blurbOf, countByCategory, filterCards, isFiltering, neighboursOf, NO_FILTERS, pageOf, PAGE_SIZE, searchText, type Filters } from './library-model';

const card = (over: Partial<LibraryCard> & { id: string }): LibraryCard => ({
  slug: over.id, name: over.id, description: '', category: 'GENERAL', libraryCategory: 'General', difficulty: 'MEDIUM', channel: 'EMAIL', estimatedMinutes: null, objective: null, learningObjectives: [], redFlagCount: 0,
  motivations: [], targetAudience: null, tags: [], recommended: false, version: 1, landingPageTemplateId: null, trainingId: null, riskSignals: [], publishedAt: '2026-01-01T00:00:00Z', subject: null, senderName: null, ...over,
});
const cards = [
  card({ id: 'a', name: 'Facture fournisseur', libraryCategory: 'Finance', difficulty: 'HARD', subject: 'Nouvelle facture FA-2026-0417', senderName: 'Facturation Delmas', recommended: true, publishedAt: '2026-03-01T00:00:00Z' }),
  card({ id: 'b', name: 'Colis en attente', libraryCategory: 'General', difficulty: 'EASY', subject: 'Votre colis n’a pas pu être livré', senderName: 'Colis Express', tags: ['livraison'], publishedAt: '2026-02-01T00:00:00Z' }),
  card({ id: 'c', name: 'Apple', libraryCategory: 'General', difficulty: 'EASY', objective: 'VERIFY_SENDER', publishedAt: '2026-01-01T00:00:00Z' }),
];
const ids = (list: LibraryCard[]) => list.map((c) => c.id);
const f = (patch: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...patch });
const none = new Set<string>();

describe('filterCards', () => {
  it('keeps everything without filters, newest first', () => expect(ids(filterCards(cards, NO_FILTERS, none))).toEqual(['a', 'b', 'c']));
  it('filters by category, recommended, difficulty — and combines them', () => {
    expect(ids(filterCards(cards, f({ category: 'General' }), none))).toEqual(['b', 'c']);
    expect(ids(filterCards(cards, f({ category: 'RECOMMENDED' }), none))).toEqual(['a']);
    expect(ids(filterCards(cards, f({ category: 'General', difficulty: 'EASY' }), none))).toEqual(['b', 'c']);
    expect(ids(filterCards(cards, f({ category: 'Finance', difficulty: 'EASY' }), none))).toEqual([]);
  });
  it('searches the name, the subject, the sender, the tags and the objective sentence', () => {
    expect(ids(filterCards(cards, f({ search: 'facture' }), none))).toEqual(['a']);
    expect(ids(filterCards(cards, f({ search: 'colis express' }), none))).toEqual(['b']);
    expect(ids(filterCards(cards, f({ search: 'LIVRAISON' }), none))).toEqual(['b']);
    expect(ids(filterCards(cards, f({ search: 'expéditeur' }), none))).toEqual(['c']);
    expect(ids(filterCards(cards, f({ search: '  ' }), none))).toEqual(['a', 'b', 'c']);
  });
  it('keeps only favourites when asked, together with the other filters', () => {
    const fav = new Set(['b', 'a']);
    expect(ids(filterCards(cards, f({ favoritesOnly: true }), fav))).toEqual(['a', 'b']);
    expect(ids(filterCards(cards, f({ favoritesOnly: true, difficulty: 'EASY' }), fav))).toEqual(['b']);
    expect(ids(filterCards(cards, f({ favoritesOnly: true }), none))).toEqual([]);
  });
  it('sorts by name both ways', () => {
    expect(ids(filterCards(cards, f({ sort: 'name_asc' }), none))).toEqual(['c', 'b', 'a']);
    expect(ids(filterCards(cards, f({ sort: 'name_desc' }), none))).toEqual(['a', 'b', 'c']);
  });
  it('does not mutate its input', () => { const copy = [...cards]; filterCards(cards, f({ sort: 'name_asc' }), none); expect(cards).toEqual(copy); });
});

describe('helpers', () => {
  it('says whether the list is narrowed (the sort alone does not narrow it)', () => {
    expect(isFiltering(NO_FILTERS)).toBe(false);
    expect(isFiltering(f({ sort: 'name_asc' }))).toBe(false);
    expect(isFiltering(f({ favoritesOnly: true }))).toBe(true);
    expect(isFiltering(f({ search: 'x' }))).toBe(true);
    expect(isFiltering(f({ search: '   ' }))).toBe(false);
  });
  it('counts per category', () => expect(countByCategory(cards).get('General')).toBe(2));
  it('prefers the description, then the objective sentence, then nothing', () => {
    expect(blurbOf({ description: ' Une phrase. ', objective: 'VERIFY_SENDER' })).toBe('Une phrase.');
    expect(blurbOf({ description: '', objective: 'VERIFY_SENDER' })).toBe('Vérifier l’expéditeur');
    expect(blurbOf({ description: '', objective: 'UNKNOWN_KEY' })).toBeNull();
    expect(blurbOf({ description: '', objective: null })).toBeNull();
  });
  it('pages by PAGE_SIZE and reports what is left', () => {
    const many = Array.from({ length: PAGE_SIZE * 2 + 5 }, (_, i) => i);
    expect(pageOf(many, 1)).toMatchObject({ rest: PAGE_SIZE + 5 });
    expect(pageOf(many, 1).shown).toHaveLength(PAGE_SIZE);
    expect(pageOf(many, 3).rest).toBe(0);
    expect(pageOf([], 1)).toEqual({ shown: [], rest: 0 });
  });
  it('finds the neighbours of a card in the browsed list', () => {
    expect(neighboursOf(cards, 'b')).toMatchObject({ index: 1, total: 3, previous: cards[0], next: cards[2] });
    expect(neighboursOf(cards, 'a').previous).toBeNull();
    expect(neighboursOf(cards, 'c').next).toBeNull();
    expect(neighboursOf(cards, 'zzz').index).toBe(-1);
  });
  it('the search text carries what a card shows', () => expect(searchText(cards[0])).toContain('delmas'));
});
