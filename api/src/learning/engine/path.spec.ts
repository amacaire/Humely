import { pathFromFacts } from './path';

const t = (minutes: number) => new Date(Date.UTC(2026, 9, 1, 9, minutes));

describe('pathFromFacts — what the person did, in order', () => {
  it('a report before any click is a detection', () => {
    expect(pathFromFacts([{ type: 'REPORTED', at: t(1) }])).toEqual({ path: 'DETECTED', reportedAfter: false });
    expect(pathFromFacts([{ type: 'REPORTED', at: t(1) }, { type: 'CLICKED', at: t(5) }])).toEqual({ path: 'DETECTED', reportedAfter: false });
  });
  it('a report after a click or a submission is acknowledged, never turned into a detection', () => {
    expect(pathFromFacts([{ type: 'CLICKED', at: t(1) }, { type: 'FORM_SUBMITTED', at: t(2) }, { type: 'REPORTED', at: t(9) }])).toEqual({ path: 'CREDENTIAL', reportedAfter: true });
    expect(pathFromFacts([{ type: 'CLICKED', at: t(1) }, { type: 'REPORTED', at: t(9) }])).toEqual({ path: 'CLICKED', reportedAfter: true });
  });
  it('without any counted behaviour, the page only reveals the simulation', () => {
    expect(pathFromFacts([])).toEqual({ path: 'VIEWED', reportedAfter: false });
  });
});
