import { describe, expect, it } from 'vitest';
import { MAX_ADDRESSES, MAX_INVITATIONS, addAddresses, clientLine, estimate, figuresOf, isReadableAddress, missingSteps, readable, splitAddresses, unreadable } from './invite-form';
import type { BulkRun } from './portfolio-tools';

describe('reading typed or pasted addresses', () => {
  it('splits on lines, commas, semicolons, spaces and tabs, lower-cased', () => {
    expect(splitAddresses('Marie@Cabinet.fr, jean@cabinet.fr;\nlea@cabinet.fr\tpaul@cabinet.fr')).toEqual(['marie@cabinet.fr', 'jean@cabinet.fr', 'lea@cabinet.fr', 'paul@cabinet.fr']);
  });
  it('reads a mail header: the address between < > wins over the display name', () => {
    expect(splitAddresses('Marie Dupont <marie@cabinet.fr>; "Martin, Jean" <jean@cabinet.fr>')).toEqual(['marie@cabinet.fr', 'jean@cabinet.fr']);
  });
  it('does not require the firm’s domain', () => {
    expect(isReadableAddress('someone@gmail.com')).toBe(true);
    expect(isReadableAddress('bad-address')).toBe(false);
    expect(isReadableAddress('a@b')).toBe(false);
    expect(isReadableAddress(`${'a'.repeat(251)}@b.fr`)).toBe(false);
  });
});

describe('adding to the list', () => {
  it('keeps the unreadable ones (to be corrected) and ignores doubles, saying which', () => {
    const r = addAddresses(['a@x.fr'], 'A@x.fr, b@x.fr, nope, b@x.fr');
    expect(r.list).toEqual(['a@x.fr', 'b@x.fr', 'nope']);
    expect(r.added).toEqual(['b@x.fr', 'nope']);
    expect(r.duplicates).toEqual(['a@x.fr', 'b@x.fr']);
    expect(readable(r.list)).toHaveLength(2);
    expect(unreadable(r.list)).toEqual(['nope']);
  });
  it('stops at 25 readable addresses and returns what did not fit instead of dropping it', () => {
    const many = Array.from({ length: 28 }, (_, i) => `p${i}@x.fr`).join('\n');
    const r = addAddresses([], many);
    expect(readable(r.list)).toHaveLength(MAX_ADDRESSES);
    expect(r.overflow).toEqual(['p25@x.fr', 'p26@x.fr', 'p27@x.fr']);
    // An unreadable entry does not use up the room of a readable one.
    expect(addAddresses(readable(r.list).slice(0, 24), 'oops').list).toHaveLength(25);
  });
});

describe('the estimate', () => {
  it('is people × active clients, and says when clients cannot take an invitation', () => {
    expect(estimate(3, [{ status: 'ACTIVE' }, { status: 'ACTIVE' }, { status: 'ACTIVE' }, { status: 'ACTIVE' }])).toMatchObject({ people: 3, clients: 4, inactive: 0, atMost: 12, overLimit: false });
    expect(estimate(3, [{ status: 'ACTIVE' }, { status: 'SUSPENDED' }])).toMatchObject({ inactive: 1, atMost: 3 });
  });
  it('flags addresses × clients over the server limit', () => {
    expect(estimate(25, Array.from({ length: 9 }, () => ({ status: 'ACTIVE' as const }))).overLimit).toBe(true);
    expect(estimate(25, Array.from({ length: MAX_INVITATIONS / 25 }, () => ({ status: 'ACTIVE' as const }))).overLimit).toBe(false);
  });
  it('lists what is missing in reading order', () => {
    expect(missingSteps({ readableCount: 0, unreadableCount: 0, clients: 0, overLimit: false })).toHaveLength(2);
    expect(missingSteps({ readableCount: 2, unreadableCount: 1, clients: 3, overLimit: false })).toEqual(['Corrigez ou retirez 1 adresse illisible.']);
    expect(missingSteps({ readableCount: 2, unreadableCount: 0, clients: 3, overLimit: false })).toEqual([]);
  });
});

describe('reading the server’s run back', () => {
  const run: Pick<BulkRun, 'results'> = {
    results: [
      { organizationId: 'a', organizationName: 'A', outcome: 'OK', message: '', detail: { invited: 3, alreadyMember: 1, notDelivered: 0 } },
      { organizationId: 'b', organizationName: 'B', outcome: 'OK', message: '', detail: { invited: 2, alreadyMember: 0, notDelivered: 1 } },
      { organizationId: 'c', organizationName: 'C', outcome: 'REFUSED', message: 'Vous n’avez pas le droit.' },
      { organizationId: 'd', organizationName: 'D', outcome: 'SKIPPED', message: 'Déjà membres.', detail: { alreadyMember: 3 } },
    ],
  };
  it('adds up what each client counted', () => {
    expect(figuresOf(run)).toEqual({ invitations: 5, alreadyMember: 4, notDelivered: 1, clientsOk: 2, clientsRefused: 1, clientsFailed: 0, clientsNothing: 1 });
  });
  it('words a client line in the conditional before sending and in the past after', () => {
    expect(clientLine(run.results[0], true)).toBe('3 invitations seront envoyées · 1 personne déjà membre, écartée');
    expect(clientLine(run.results[0], false)).toBe('3 invitations envoyées · 1 personne déjà membre, écartée');
    expect(clientLine(run.results[2], true)).toBe('Vous n’avez pas le droit.');
  });
});
