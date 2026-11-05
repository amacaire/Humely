import { averageScore, badgeForRecipient, scoreRecipient } from './awareness-score';

const flags = (overrides: Partial<Parameters<typeof scoreRecipient>[0]> = {}) => ({
  opened: false,
  clicked: false,
  visited: false,
  submitted: false,
  reported: false,
  ...overrides,
});

describe('scoreRecipient', () => {
  it('scores no interaction at all as 90 (the best outcome short of actively reporting)', () => {
    expect(scoreRecipient(flags())).toBe(90);
  });

  it('scores opened-only as 75', () => {
    expect(scoreRecipient(flags({ opened: true }))).toBe(75);
  });

  it('scores clicked or visited (without submitting) as 40', () => {
    expect(scoreRecipient(flags({ opened: true, clicked: true }))).toBe(40);
    expect(scoreRecipient(flags({ opened: true, visited: true }))).toBe(40);
  });

  it('scores a submitted credential as 0, the worst outcome', () => {
    expect(scoreRecipient(flags({ opened: true, clicked: true, submitted: true }))).toBe(0);
  });

  it('scores reporting first as 100, the detection', () => {
    expect(scoreRecipient(flags({ opened: true, clicked: true, submitted: true, reported: true }))).toBe(100);
  });

  it('never scores a report made after a mistake as a detection: the mistake counts, plus a bonus for the reflex', () => {
    expect(scoreRecipient(flags({ opened: true, clicked: true, submitted: true, reported: true, reportedAfterFailure: true }))).toBe(20);
    expect(scoreRecipient(flags({ opened: true, clicked: true, reported: true, reportedAfterFailure: true }))).toBe(60);
    expect(badgeForRecipient(flags({ opened: true, clicked: true, submitted: true, reported: true, reportedAfterFailure: true }))).toBe('AT_RISK');
  });
});

describe('badgeForRecipient', () => {
  it('maps the score ranges to SAFE / INTERMEDIATE / AT_RISK consistently with scoreRecipient', () => {
    expect(badgeForRecipient(flags())).toBe('SAFE'); // 90
    expect(badgeForRecipient(flags({ opened: true }))).toBe('SAFE'); // 75
    expect(badgeForRecipient(flags({ opened: true, clicked: true }))).toBe('INTERMEDIATE'); // 40
    expect(badgeForRecipient(flags({ opened: true, clicked: true, submitted: true }))).toBe('AT_RISK'); // 0
  });
});

describe('averageScore', () => {
  it('returns 0 for an empty list rather than NaN (division by zero)', () => {
    expect(averageScore([])).toBe(0);
  });

  it('averages and rounds to the nearest whole point', () => {
    expect(averageScore([100, 0, 90])).toBe(63); // 190/3 = 63.33 -> 63
    expect(averageScore([90, 90])).toBe(90);
  });
});
