import { describe, expect, it } from 'vitest';
import { GENERATION_MINUTES, generationShape } from './ai-assistant';

describe('generationShape', () => {
  it('announces a bigger proposal for a longer duration, for every duration offered', () => {
    const sizes = GENERATION_MINUTES.map((m) => generationShape(m).contents[1]);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes).size).toBe(GENERATION_MINUTES.length);
  });
  it('says what the server is asked for (api/src/ai/course-prompts.ts shapeFor)', () => {
    expect(generationShape(5)).toEqual({ contents: [6, 8], questions: [2, 3] });
    expect(generationShape(10)).toEqual({ contents: [9, 12], questions: [3, 4] });
    expect(generationShape(15)).toEqual({ contents: [12, 15], questions: [4, 5] });
    expect(generationShape(20)).toEqual({ contents: [15, 18], questions: [5, 6] });
  });
});
