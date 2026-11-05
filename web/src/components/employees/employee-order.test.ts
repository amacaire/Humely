import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readEmployeeOrder, saveEmployeeOrder } from './employee-order';

describe('employee list order (previous / next)', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips the ids and the list url (filters included)', () => {
    saveEmployeeOrder(['a', 'b', 'c'], '/employees?status=ACTIVE&page=2');
    expect(readEmployeeOrder()).toEqual({ ids: ['a', 'b', 'c'], listUrl: '/employees?status=ACTIVE&page=2' });
  });
  it('rejects a foreign or malformed value (no open redirect through "back to the list")', () => {
    store.set('humely:employees:order', JSON.stringify({ ids: ['a'], listUrl: 'https://evil.example' }));
    expect(readEmployeeOrder()).toBeNull();
    store.set('humely:employees:order', 'not json');
    expect(readEmployeeOrder()).toBeNull();
    store.set('humely:employees:order', JSON.stringify({ ids: 'x', listUrl: '/employees' }));
    expect(readEmployeeOrder()).toBeNull();
  });
  it('ignores non-string ids and survives a blocked storage', () => {
    store.set('humely:employees:order', JSON.stringify({ ids: ['a', 3, null], listUrl: '/employees' }));
    expect(readEmployeeOrder()?.ids).toEqual(['a']);
    vi.stubGlobal('window', { sessionStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } });
    expect(readEmployeeOrder()).toBeNull();
    expect(() => saveEmployeeOrder(['a'], '/employees')).not.toThrow();
  });
});
