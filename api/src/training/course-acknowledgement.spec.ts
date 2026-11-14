import type { CourseDocument, EngagementItem } from './course-content';
import { DEFAULT_ENGAGEMENT_LABEL, effectiveLabel, engagementsOf, missingAcknowledgements, statementDigest } from './course-acknowledgement';

const item = (over: Partial<EngagementItem> = {}): EngagementItem => ({ id: 'e1', type: 'ENGAGEMENT', title: 'Charte', statement: 'Texte', checkboxLabel: 'OK', ...over });
const doc = (...items: EngagementItem[]): CourseDocument => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items: [{ id: 'sl', type: 'SLIDE', title: '', content: '' }, ...items] }] });

describe('course acknowledgement', () => {
  it('finds the engagements and only them', () => {
    expect(engagementsOf(doc(item(), item({ id: 'e2' }))).map((e) => e.id)).toEqual(['e1', 'e2']);
  });
  it('uses the default sentence when the author left it empty', () => {
    expect(effectiveLabel(item({ checkboxLabel: '  ' }))).toBe(DEFAULT_ENGAGEMENT_LABEL);
    expect(effectiveLabel(item())).toBe('OK');
  });
  it('fingerprints the wording: stable for the same text, different when any part changes', () => {
    expect(statementDigest(item())).toBe(statementDigest(item()));
    expect(statementDigest(item())).toMatch(/^[0-9a-f]{64}$/);
    expect(statementDigest(item({ statement: 'Autre' }))).not.toBe(statementDigest(item()));
    expect(statementDigest(item({ title: 'Autre' }))).not.toBe(statementDigest(item()));
    expect(statementDigest(item({ checkboxLabel: 'Autre' }))).not.toBe(statementDigest(item()));
  });
  it('ignores surrounding whitespace, and an empty sentence equals the default one', () => {
    expect(statementDigest(item({ statement: ' Texte ' }))).toBe(statementDigest(item()));
    expect(statementDigest(item({ checkboxLabel: '' }))).toBe(statementDigest(item({ checkboxLabel: DEFAULT_ENGAGEMENT_LABEL })));
  });
  it('lists what is still to confirm', () => {
    const d = doc(item(), item({ id: 'e2' }));
    expect(missingAcknowledgements(d, [])).toEqual(['e1', 'e2']);
    expect(missingAcknowledgements(d, ['e1'])).toEqual(['e2']);
    expect(missingAcknowledgements(d, ['e1', 'e2', 'zzz'])).toEqual([]);
    expect(missingAcknowledgements(doc(), [])).toEqual([]);
  });
});
