import { describe, expect, it } from 'vitest';
import { ALL_THEMES, filterModels, modelSizeLabel, themesOf, type TrainingModel } from './training-models';

const model = (id: string, category: string): TrainingModel => ({ id, title: id, description: '', category, difficulty: null, durationMinutes: null, thumbnailUrl: null, contentCount: 5, questionCount: 2, interactiveCount: 0, outline: [] });
const models = [model('a', 'Phishing'), model('b', 'Mots de passe'), model('c', 'Phishing')];

describe('training models', () => {
  it('lists each theme once, in alphabetical order', () => {
    expect(themesOf(models)).toEqual(['Mots de passe', 'Phishing']);
    expect(themesOf([])).toEqual([]);
  });

  it('filters by theme, or keeps everything', () => {
    expect(filterModels(models, 'Phishing').map((m) => m.id)).toEqual(['a', 'c']);
    expect(filterModels(models, ALL_THEMES)).toHaveLength(3);
    expect(filterModels(models, 'Inconnu')).toEqual([]);
  });

  it('describes the size of a model with the right plurals', () => {
    expect(modelSizeLabel({ contentCount: 5, questionCount: 2, interactiveCount: 0 })).toBe('5 contenus · 2 questions');
    expect(modelSizeLabel({ contentCount: 1, questionCount: 1, interactiveCount: 1 })).toBe('1 contenu · 1 question · 1 activité interactive');
    expect(modelSizeLabel({ contentCount: 3, questionCount: 0, interactiveCount: 2 })).toBe('3 contenus · 2 activités interactives');
  });
});
