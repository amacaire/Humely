import { describe, expect, it } from 'vitest';
import { splitAction } from './wording';

describe('splitAction', () => {
  it('leads with the gesture and keeps the how for the details', () => {
    expect(splitAction('Accompagner les 5 personnes qui ont saisi leurs identifiants : rappel court sur le signalement.'))
      .toEqual({ headline: 'Accompagner les 5 personnes qui ont saisi leurs identifiants', how: 'rappel court sur le signalement.', flags: undefined });
  });

  it('moves the scenario warning signs out of the headline without losing them', () => {
    const r = splitAction('Rappeler aux destinataires les signes d’alerte d’un message frauduleux (signes d’alerte du scénario : Une urgence, Un lien étrange), puis refaire une simulation de difficulté comparable.');
    expect(r.headline).toBe('Rappeler aux destinataires les signes d’alerte d’un message frauduleux, puis refaire une simulation de difficulté comparable');
    expect(r.flags).toBe('Une urgence, Un lien étrange');
  });

  it('returns a sentence of another shape whole', () => {
    expect(splitAction('Affecter une formation de suivi aux personnes qui ont cliqué.')).toEqual({ headline: 'Affecter une formation de suivi aux personnes qui ont cliqué', flags: undefined });
  });
});
