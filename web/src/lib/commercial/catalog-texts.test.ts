import { describe, expect, it } from 'vitest';
import { FEATURES, MODULE_LABELS, PLAN_MARKETING } from './catalog';
import { catalogText, isCatalogText } from './catalog-texts';
import { translate } from '../i18n';

const english = (key: string, vars?: Record<string, string | number>) => translate('en', key, vars);

describe('catalogue texts in English', () => {
  it('lists every text of the offers, features and modules the application shows', () => {
    const shown = [
      ...Object.values(PLAN_MARKETING).flatMap((p) => [p.name, p.tagline, ...p.includes]),
      ...Object.values(FEATURES).flatMap((f) => [f.label, f.description]),
      ...Object.values(MODULE_LABELS),
    ];
    const unlisted = shown.filter((text) => !isCatalogText(text) && catalogText(text, english) === text);
    expect(unlisted).toEqual([]);
  });

  it('recomposes the texts that carry a number or an availability word', () => {
    expect(catalogText('Assistant IA : 300 requêtes par mois', english)).toBe('AI assistant: 300 requests per month');
    expect(catalogText('Authentification unique (SSO) : bientôt', english)).toBe('Single sign-on (SSO): soon');
    expect(catalogText('Humely Vault, gestionnaire de mots de passe : disponible à la commercialisation', english)).toBe('Humely Vault, password manager: available at launch');
  });

  it('leaves a text it does not know untouched', () => {
    expect(catalogText('Autre chose', english)).toBe('Autre chose');
  });
});
