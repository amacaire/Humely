import { describe, expect, it } from 'vitest';
import { displayName, filterQuery, hasActiveFilters, listQuery, needsCompletion, parseListState, segmentsQuery } from './employee-list';

const parse = (qs: string) => parseListState(new URLSearchParams(qs));

describe('parseListState', () => {
  it('defaults to everyone, by name, 25 a page', () => {
    expect(parse('')).toEqual({ search: '', status: '', segment: '', group: '', department: '', sort: 'name', page: 1, size: 25 });
  });
  it('reads every filter from the URL', () => {
    expect(parse('q=ma&status=INACTIVE&group=g1&department=Finance&sort=department&page=3&size=50')).toEqual({ search: 'ma', status: 'INACTIVE', segment: '', group: 'g1', department: 'Finance', sort: 'department', page: 3, size: 50 });
  });
  it('ignores unknown values instead of failing', () => {
    expect(parse('status=zzz&sort=zzz&segment=zzz&page=-4&size=7')).toMatchObject({ status: '', sort: 'name', segment: '', page: 1, size: 25 });
  });
  it('lets a segment replace the status filter: it only ever describes active people', () => {
    expect(parse('segment=overdue&status=ARCHIVED')).toMatchObject({ segment: 'overdue', status: '' });
  });
});

describe('queries', () => {
  const state = parse('q=ma&segment=no_group&group=g1&department=Finance&sort=overdue&page=2&size=10');
  it('gives the list everything, the learning column on request', () => {
    expect(listQuery(state, true)).toBe('search=ma&segment=no_group&groupId=g1&department=Finance&page=2&limit=10&sort=overdue&include=learning');
    expect(listQuery(state, false)).not.toContain('include=');
  });
  it('gives a global selection and the export the same filters, but no page or sort', () => {
    expect(filterQuery(state)).toBe('search=ma&segment=no_group&groupId=g1&department=Finance');
    expect(filterQuery(parse('status=ARCHIVED'))).toBe('status=ARCHIVED');
  });
  it('gives the counters neither the status nor a segment', () => {
    expect(segmentsQuery(state)).toBe('search=ma&groupId=g1&department=Finance');
    expect(segmentsQuery(parse('status=INACTIVE&segment=overdue'))).toBe('');
  });
  it('knows when filters are on', () => {
    expect(hasActiveFilters(parse(''))).toBe(false);
    expect(hasActiveFilters(parse('segment=arrived'))).toBe(true);
    expect(hasActiveFilters(parse('department=none'))).toBe(true);
  });
});

describe('names', () => {
  it('shows what is known, and the address when nothing is', () => {
    expect(displayName({ firstName: 'Marie', lastName: 'Dupont', email: 'm@x.fr' })).toBe('Marie Dupont');
    expect(displayName({ firstName: 'Marie', lastName: '—', email: 'm@x.fr' })).toBe('Marie');
    expect(displayName({ firstName: '—', lastName: '—', email: 'm@x.fr' })).toBe('m@x.fr');
  });
  it('flags a sheet to complete', () => {
    expect(needsCompletion({ firstName: '—', lastName: 'Dupont' })).toBe(true);
    expect(needsCompletion({ firstName: 'Marie', lastName: '' })).toBe(true);
    expect(needsCompletion({ firstName: 'Marie', lastName: 'Dupont' })).toBe(false);
  });
});
