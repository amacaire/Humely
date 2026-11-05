import { AUTOMATED_CLICK_MAX_SECONDS, classifyInteraction, minHumanClickSeconds } from './interaction-filter';

const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';
const sentAt = new Date('2026-10-01T09:00:00Z');
const at = (seconds: number) => new Date(sentAt.getTime() + seconds * 1000);
const base = { kind: 'CLICKED' as const, method: 'GET', userAgent: BROWSER, sentAt, completedAt: null, now: at(600) };

describe('classifyInteraction', () => {
  it('counts a person clicking from a browser, minutes after the e-mail arrived', () => {
    expect(classifyInteraction(base)).toEqual({ counted: true });
  });
  it('sets aside link scanners: HEAD requests, missing or bot user agents, Office link pre-fetch', () => {
    expect(classifyInteraction({ ...base, method: 'HEAD' })).toMatchObject({ counted: false, reason: 'automated', detail: 'head-request' });
    expect(classifyInteraction({ ...base, userAgent: '' })).toMatchObject({ counted: false, reason: 'automated', detail: 'no-user-agent' });
    expect(classifyInteraction({ ...base, userAgent: 'python-requests/2.31' })).toMatchObject({ reason: 'automated', detail: 'scanner-user-agent' });
    expect(classifyInteraction({ ...base, userAgent: 'Microsoft Office/16.0 (Windows NT 10.0; Microsoft Outlook 16.0.17126)' })).toMatchObject({ reason: 'automated' });
    expect(classifyInteraction({ ...base, userAgent: 'Mozilla/5.0 (compatible; Barracuda Sentinel)' })).toMatchObject({ reason: 'automated' });
    expect(classifyInteraction({ ...base, userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' })).toMatchObject({ reason: 'automated' });
    expect(classifyInteraction({ ...base, userAgent: 'AdsBot-Google (+http://www.google.com/adsbot.html)' })).toMatchObject({ reason: 'automated' });
  });
  it('does not mistake a phone whose model name contains "bot" for a scanner', () => {
    expect(classifyInteraction({ ...base, userAgent: 'Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36' })).toEqual({ counted: true });
  });
  it('sets aside a click faster than a person could read the message, but not one just after the threshold', () => {
    expect(classifyInteraction({ ...base, now: at(3) })).toMatchObject({ counted: false, reason: 'automated', detail: 'too-fast-after-sending' });
    expect(classifyInteraction({ ...base, now: at(AUTOMATED_CLICK_MAX_SECONDS + 1) })).toEqual({ counted: true });
  });
  it('never applies the speed rule to a landing-page visit, a submission or a report', () => {
    expect(classifyInteraction({ ...base, kind: 'VISITED', now: at(3) })).toEqual({ counted: true });
    expect(classifyInteraction({ ...base, kind: 'FORM_SUBMITTED', userAgent: '', now: at(3) })).toEqual({ counted: true });
    expect(classifyInteraction({ ...base, kind: 'REPORTED', userAgent: '' })).toEqual({ counted: true });
  });
  it('sets aside anything after the observation window (7 days after the last sending), whoever does it', () => {
    const completedAt = new Date('2026-10-01T10:00:00Z');
    const day = 86_400_000;
    expect(classifyInteraction({ ...base, completedAt, now: new Date(completedAt.getTime() + 6 * day) })).toEqual({ counted: true });
    expect(classifyInteraction({ ...base, kind: 'REPORTED', completedAt, now: new Date(completedAt.getTime() + 8 * day) })).toMatchObject({ counted: false, reason: 'late' });
  });
});

describe('a campaign with its own observation window', () => {
  const completedAt = new Date('2026-10-01T10:00:00Z');
  const day = 86_400_000;
  it('counts until the end of that window, whatever the default', () => {
    expect(classifyInteraction({ ...base, completedAt, observationDays: 30, now: new Date(completedAt.getTime() + 20 * day) })).toEqual({ counted: true });
    expect(classifyInteraction({ ...base, completedAt, observationDays: 30, now: new Date(completedAt.getTime() + 31 * day) })).toMatchObject({ counted: false, reason: 'late' });
    expect(classifyInteraction({ ...base, completedAt, observationDays: 2, now: new Date(completedAt.getTime() + 3 * day) })).toMatchObject({ counted: false, reason: 'late' });
  });
});

describe('minHumanClickSeconds', () => {
  it('defaults to the built-in threshold and accepts an explicit override, 0 included', () => {
    expect(minHumanClickSeconds({})).toBe(AUTOMATED_CLICK_MAX_SECONDS);
    expect(minHumanClickSeconds({ TRACKING_MIN_HUMAN_CLICK_SECONDS: '0' })).toBe(0);
    expect(minHumanClickSeconds({ TRACKING_MIN_HUMAN_CLICK_SECONDS: 'abc' })).toBe(AUTOMATED_CLICK_MAX_SECONDS);
    expect(classifyInteraction({ kind: 'CLICKED', userAgent: 'Mozilla/5.0 Chrome/126', sentAt: new Date(0), completedAt: null, now: new Date(2000) }, 0)).toEqual({ counted: true });
  });
});
