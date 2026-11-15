import { describe, expect, it } from 'vitest';
import { LOCALES, UI } from './learning-i18n';

const PATHS = ['DETECTED', 'CREDENTIAL', 'CLICKED', 'VIEWED'] as const;
const STATUSES = ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'] as const;

describe('the bilan page words, in every language', () => {
  for (const locale of LOCALES) {
    const s = UI[locale].summary;

    it(`${locale}: every path has its own lead and outcome`, () => {
      for (const path of PATHS) {
        expect(s.lead[path].length).toBeGreaterThan(20);
        expect(s.outcome[path].length).toBeGreaterThan(3);
      }
    });

    it(`${locale}: the course button says what will happen, from the person's real progress (never a bare « Voir »)`, () => {
      for (const status of STATUSES) {
        expect(s.training.cta[status]).not.toMatch(/^(voir|continuer|en savoir plus|see|continue|learn more)$/i);
        expect(s.training.hint[status].length).toBeGreaterThan(10);
      }
      expect(s.training.cta.ASSIGNED).not.toBe(s.training.cta.IN_PROGRESS);
      expect(s.training.cta.IN_PROGRESS).not.toBe(s.training.cta.COMPLETED);
      expect(s.training.status.ASSIGNED).toBeNull(); // nothing to announce before it is started
    });

    it(`${locale}: the course facts agree in number`, () => {
      expect(s.training.minutes(8)).toContain('8');
      expect(s.training.questions(1)).not.toMatch(/s$/);
      expect(s.training.questions(5)).toMatch(/s$/);
      expect(s.reviewedOf(6, 6)).toContain('6');
    });

    it(`${locale}: the report-by-mail button names the address`, () => {
      expect(s.reportMail('securite@example.com')).toContain('securite@example.com');
    });
  }

  it('nobody who clicked is told off: no lead of the bilan blames, and a detection is the only one congratulated', () => {
    for (const locale of LOCALES) {
      for (const path of ['CREDENTIAL', 'CLICKED', 'VIEWED'] as const) expect(UI[locale].summary.lead[path]).not.toMatch(/erreur|faute|échec|mistake|failed|fault/i);
    }
    expect(UI.fr.summary.lead.DETECTED).toMatch(/bon réflexe/);
  });
});
