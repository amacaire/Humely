import { describe, expect, it } from 'vitest';
import { REFLEX_GUIDES, countBest, defaultMistakeTab, flagForGesture, plain } from './learning-reflexes';
import type { RedFlag } from './learning-types';

const flag = (type: RedFlag['type']): RedFlag => ({ id: type, type, label: type, description: '', explanation: '', recommendedBehavior: '', severity: 'MEDIUM', target: { field: 'none' }, source: 'ANALYSIS' });
const moment = (types: RedFlag['type'][], over: { present?: boolean; source?: 'curated' | 'author' | 'detected' | 'generic' } = {}) => ({
  redFlags: types.map(flag),
  flagsSource: over.source ?? 'detected',
  scenario: { present: over.present ?? true } as never,
});

describe('reflex guide content', () => {
  for (const locale of ['fr', 'en'] as const) {
    const guide = REFLEX_GUIDES[locale];

    it(`${locale}: every situation has exactly one best answer and an explanation for each answer`, () => {
      expect(guide.situations).toHaveLength(4);
      for (const situation of guide.situations) {
        expect(situation.options.filter((option) => option.tone === 'best')).toHaveLength(1);
        expect(new Set(situation.options.map((option) => option.tone))).toEqual(new Set(['best', 'partial', 'risky']));
        for (const option of situation.options) expect(option.why.trim().length).toBeGreaterThan(20);
        expect(situation.takeaway.trim()).not.toBe('');
      }
    });

    it(`${locale}: the best answer is not always in the same position`, () => {
      const positions = guide.situations.map((situation) => situation.options.findIndex((option) => option.tone === 'best'));
      expect(new Set(positions).size).toBeGreaterThan(1);
    });

    it(`${locale}: gestures are four, and the situations point at real gestures`, () => {
      expect(guide.gestures).toHaveLength(4);
      for (const situation of guide.situations) expect(situation.reflex).toBeLessThan(guide.gestures.length);
    });

    it(`${locale}: fictional senders use reserved example domains only`, () => {
      for (const situation of guide.situations) {
        expect(situation.mail.fromAddress).toMatch(/\.example$/);
        if (situation.mail.replyTo) expect(situation.mail.replyTo).toMatch(/\.example$/);
        if (situation.mail.link) expect(new URL(situation.mail.link.href).hostname).toMatch(/\.example$/);
      }
      for (const gesture of guide.gestures) for (const row of gesture.demo?.rows ?? []) if (plain(row.value).includes('@')) expect(plain(row.value)).toMatch(/\.example$/);
    });

    it(`${locale}: every message carries what a real client would show (a date, and something to inspect)`, () => {
      for (const situation of guide.situations) {
        expect(situation.mail.date.trim()).not.toBe('');
        expect(Boolean(situation.mail.link || situation.mail.attachment || situation.mail.replyTo || situation.reveal)).toBe(true);
      }
    });

    it(`${locale}: both mistake paths tell to warn quickly, never to hide it`, () => {
      expect(guide.mistake.clicked).toHaveLength(4);
      expect(guide.mistake.entered).toHaveLength(4);
      expect(guide.avoid.join(' ')).toMatch(/cacher|hide/i);
    });

    it(`${locale}: the lookalike address differs from the genuine one by exactly one character`, () => {
      const situation = guide.situations.find((item) => item.reveal);
      expect(situation).toBeDefined();
      const genuine = situation!.reveal!.genuine;
      const received = plain(situation!.reveal!.received);
      expect(received).toHaveLength(genuine.length);
      expect([...genuine].filter((char, index) => char !== received[index])).toHaveLength(1);
    });
  }
});

describe('flagForGesture', () => {
  it('picks the clue of the exercise that illustrates each reflex', () => {
    const m = moment(['LINK', 'DOMAIN', 'URGENCY']);
    expect(flagForGesture(m, 0)?.type).toBe('URGENCY');
    expect(flagForGesture(m, 1)?.type).toBe('DOMAIN');
    expect(flagForGesture(m, 2)?.type).toBe('LINK');
    expect(flagForGesture(m, 3)).toBeNull();
  });

  it('prefers a clue that shows the real value next to the expected one', () => {
    const m = moment(['SENDER', 'DOMAIN']);
    m.redFlags[1] = { ...m.redFlags[1], comparison: { actual: 'gmail.com', expected: 'dropbox.com' } };
    expect(flagForGesture(m, 1)?.type).toBe('DOMAIN');
  });

  it('says nothing when there is no real message, or only the generic fallback list', () => {
    expect(flagForGesture(moment(['LINK'], { present: false }), 2)).toBeNull();
    expect(flagForGesture(moment(['LINK'], { source: 'generic' }), 2)).toBeNull();
  });

  it('returns null for a reflex that no clue illustrates, and for an unknown position', () => {
    expect(flagForGesture(moment(['LINK']), 0)).toBeNull();
    expect(flagForGesture(moment(['LINK']), 9)).toBeNull();
  });
});

describe('defaultMistakeTab / countBest', () => {
  it('starts the person who typed credentials on the matching path', () => {
    expect(defaultMistakeTab('CREDENTIAL')).toBe('entered');
    expect(defaultMistakeTab('CLICKED')).toBe('clicked');
    expect(defaultMistakeTab('DETECTED')).toBe('clicked');
    expect(defaultMistakeTab('VIEWED')).toBe('clicked');
  });

  it('counts the strongest answers and ignores unanswered situations', () => {
    const { situations } = REFLEX_GUIDES.fr;
    const best = situations.map((situation) => situation.options.findIndex((option) => option.tone === 'best'));
    expect(countBest(situations, best)).toBe(4);
    expect(countBest(situations, [best[0], null, null, null])).toBe(1);
    expect(countBest(situations, [null, null, null, null])).toBe(0);
  });
});
