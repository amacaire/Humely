import { describe, expect, it } from 'vitest';
import { collectIssues, defaultFirstCampaign, firstBlockedStep, nameTakenBy, suggestedName, type AutomationInput } from './automation-model';

const base: AutomationInput = {
  isEdit: false, name: 'Simulation mensuelle', nameTaken: false, startUtcMs: 2_000, nowMs: 1_000, audienceType: 'ALL_EMPLOYEES', selectionCount: 0,
  mode: 'MANUAL_APPROVAL', acknowledged: false, approvalLocked: false, reportOn: false, reportRecipients: 0,
};
const codes = (patch: Partial<AutomationInput>) => collectIssues({ ...base, ...patch }).map((i) => i.code);

describe('collectIssues', () => {
  it('has nothing to say about a complete setup', () => expect(codes({})).toEqual([]));
  it('asks for a first date, and for one in the future', () => {
    expect(codes({ startUtcMs: null })).toEqual(['start-missing']);
    expect(codes({ startUtcMs: 1_000 })).toEqual(['start-past']);
    expect(codes({ startUtcMs: 999 })).toEqual(['start-past']);
  });
  it('does not judge the first date when editing (the next run is recalculated by the server)', () => expect(codes({ isEdit: true, startUtcMs: null })).toEqual([]));
  it('needs someone in a selection, but not for the whole organisation', () => {
    expect(codes({ audienceType: 'SELECTION', selectionCount: 0 })).toEqual(['audience-empty']);
    expect(codes({ audienceType: 'SELECTION', selectionCount: 2 })).toEqual([]);
    expect(codes({ audienceType: 'ALL_EMPLOYEES', selectionCount: 0 })).toEqual([]);
  });
  it('asks for the acknowledgement of automatic sending, unless the approval is read-only', () => {
    expect(codes({ mode: 'AUTOMATIC' })).toEqual(['acknowledge-missing']);
    expect(codes({ mode: 'AUTOMATIC', acknowledged: true })).toEqual([]);
    expect(codes({ mode: 'AUTOMATIC', approvalLocked: true })).toEqual([]);
    expect(codes({ mode: 'MANUAL_APPROVAL' })).toEqual([]);
  });
  it('needs an address when the report is on', () => {
    expect(codes({ reportOn: true, reportRecipients: 0 })).toEqual(['report-recipients-missing']);
    expect(codes({ reportOn: true, reportRecipients: 1 })).toEqual([]);
  });
  it('needs a name that is not taken', () => {
    expect(codes({ name: '   ' })).toEqual(['name-missing']);
    expect(codes({ nameTaken: true })).toEqual(['name-taken']);
  });
  it('maps every issue to the step that fixes it', () => {
    const all = collectIssues({ ...base, startUtcMs: null, audienceType: 'SELECTION', mode: 'AUTOMATIC', reportOn: true, name: '' });
    expect(all.map((i) => i.step)).toEqual(['rhythm', 'audience', 'behaviour', 'behaviour', 'review']);
    expect(firstBlockedStep(all)).toBe('rhythm');
    expect(firstBlockedStep([])).toBeNull();
  });
});

describe('nameTakenBy', () => {
  const list = [{ id: 'a', name: 'Simulation  Mensuelle', status: 'ACTIVE' }, { id: 'b', name: 'Ancienne', status: 'ARCHIVED' }];
  it('ignores case and spacing', () => expect(nameTakenBy(list, ' simulation mensuelle ')).toBe(true));
  it('lets an archived name be reused and a programme keep its own name', () => {
    expect(nameTakenBy(list, 'Ancienne')).toBe(false);
    expect(nameTakenBy(list, 'Simulation mensuelle', 'a')).toBe(false);
  });
  it('says nothing for an empty name or a list not loaded yet', () => {
    expect(nameTakenBy(list, '')).toBe(false);
    expect(nameTakenBy(undefined, 'x')).toBe(false);
  });
});

describe('proposals', () => {
  it('proposes a name from the cadence', () => {
    expect(suggestedName('MONTHLY')).toBe('Simulation mensuelle');
    expect(suggestedName('???')).toBe('Simulation automatique');
  });
  it('proposes tomorrow at the same round hour, in the zone of the organisation', () => {
    expect(defaultFirstCampaign('2026-11-30T14:37')).toBe('2026-12-01T14:00');
    expect(defaultFirstCampaign('2026-12-31T23:59')).toBe('2027-01-01T23:00');
    expect(defaultFirstCampaign('nope')).toBe('');
  });
});
