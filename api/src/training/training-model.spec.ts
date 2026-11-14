import type { CourseDocument } from './course-content';
import { MAX_OUTLINE, summarizeModel } from './training-model';

const doc = (items: CourseDocument['sections'][number]['items'], sections = 1): CourseDocument => ({ version: 1, objectives: [], sections: Array.from({ length: sections }, (_, i) => ({ id: `s${i}`, title: '', items: i === 0 ? items : [] })) });
const point = (n: number) => ({ id: `p${n}`, type: 'KEY_POINT' as const, title: `Point ${n}`, body: 'x' });
const question = (n: number, prompt = `Question ${n} ?`) => ({ id: `q${n}`, type: 'QUESTION' as const, kind: 'SINGLE' as const, prompt, description: '', options: [{ id: 'a', text: 'a' }, { id: 'b', text: 'b' }], correctOptionIds: ['a'], explanationCorrect: '', explanationIncorrect: '' });

describe('summarizeModel', () => {
  it('counts the contents, the questions and the interactive activities', () => {
    const summary = summarizeModel(doc([point(1), point(2), question(1), { id: 'h', type: 'EMAIL_HOTSPOT', title: 'Mail', instruction: '', mode: 'explore', zones: [] }, { id: 'pw', type: 'PASSWORD_SIMULATOR', title: 'Simulateur', intro: '', conclusion: '' } as never]));
    expect(summary).toMatchObject({ contentCount: 5, questionCount: 1, interactiveCount: 2 });
  });

  it('lists the contents in reading order with their own title, or the prompt of a question', () => {
    const { outline } = summarizeModel(doc([point(1), question(1, 'Que faites-vous ?')]));
    expect(outline).toEqual([{ type: 'KEY_POINT', label: 'Point 1' }, { type: 'QUESTION', label: 'Que faites-vous ?' }]);
  });

  it('shows at most ten entries and clips a long label', () => {
    const many = summarizeModel(doc(Array.from({ length: 14 }, (_, i) => point(i))));
    expect(many.outline).toHaveLength(MAX_OUTLINE);
    expect(many.contentCount).toBe(14);
    expect(summarizeModel(doc([question(1, 'x'.repeat(300))])).outline[0].label.length).toBeLessThanOrEqual(80);
  });

  it('handles an empty course', () => {
    expect(summarizeModel(doc([]))).toEqual({ contentCount: 0, questionCount: 0, interactiveCount: 0, outline: [] });
  });
});
