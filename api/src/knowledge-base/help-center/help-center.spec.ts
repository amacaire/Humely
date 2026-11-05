import { HELP_ARTICLES } from './content';
import { HELP_CATEGORIES, helpCategoryRank, isHelpCategory } from './categories';
import { LEGACY_TITLES, planHelpSync, type HelpRow } from './sync-plan';

const identity = (html: string) => html;
const row = (over: Partial<HelpRow>): HelpRow => ({ id: 'r', slug: null, title: 't', summary: null, body: 'b', category: 'Prise en main', sortOrder: 100, isActive: true, ...over });

describe('help centre content', () => {
  it('has unique, URL-safe slugs and only known categories', () => {
    const slugs = HELP_ARTICLES.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const a of HELP_ARTICLES) {
      expect(a.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(isHelpCategory(a.category)).toBe(true);
      expect(a.title.length).toBeGreaterThan(10);
      expect(a.summary.length).toBeGreaterThan(20);
    }
  });
  it('links only to articles that exist', () => {
    const slugs = new Set(HELP_ARTICLES.map((a) => a.slug));
    for (const a of HELP_ARTICLES) for (const [, slug] of a.body.matchAll(/href="\/help\/([^"]+)"/g)) expect(slugs.has(slug)).toBe(true);
  });
  it('starts with a numbered "Prise en main" path', () => {
    const start = HELP_ARTICLES.filter((a) => a.category === 'Prise en main').sort((a, b) => a.order - b.order).map((a) => a.slug);
    expect(start[0]).toBe('demarrer-avec-humely');
    expect(start).toEqual(expect.arrayContaining(['configurer-serveur-envoi', 'importer-collaborateurs', 'premiere-campagne', 'bouton-signaler']));
  });
  it('orders categories by the closed list, unknown ones last', () => {
    expect(helpCategoryRank('Prise en main')).toBe(0);
    expect(helpCategoryRank('Inconnue')).toBe(HELP_CATEGORIES.length);
  });
});

describe('planHelpSync', () => {
  const src = HELP_ARTICLES[0];
  it('creates a missing article, and leaves an identical one alone', () => {
    expect(planHelpSync([src], [], identity)).toEqual([{ kind: 'create', source: src, body: src.body }]);
    const same = row({ slug: src.slug, title: src.title, summary: src.summary, body: src.body, category: src.category, sortOrder: src.order });
    expect(planHelpSync([src], [same], identity)).toEqual([]);
  });
  it('updates a changed or deactivated article', () => {
    const changed = row({ id: 'x', slug: src.slug, title: 'Ancien titre', summary: src.summary, body: src.body, category: src.category, sortOrder: src.order });
    expect(planHelpSync([src], [changed], identity)).toEqual([{ kind: 'update', id: 'x', source: src, body: src.body, adopt: false }]);
    const off = row({ id: 'y', slug: src.slug, title: src.title, summary: src.summary, body: src.body, category: src.category, sortOrder: src.order, isActive: false });
    expect(planHelpSync([src], [off], identity)[0]).toMatchObject({ kind: 'update', id: 'y' });
  });
  it('adopts a hand-written article by its legacy title instead of duplicating it', () => {
    const source = HELP_ARTICLES.find((a) => a.slug === 'envoi-automatique-rapports')!;
    const legacy = row({ id: 'old', title: LEGACY_TITLES['envoi-automatique-rapports'][0] });
    expect(planHelpSync([source], [legacy], identity)).toEqual([{ kind: 'update', id: 'old', source, body: source.body, adopt: true }]);
  });
  it('retires a repository article removed from the list, never an admin-written one', () => {
    const gone = row({ id: 'g', slug: 'ancien-article' });
    const adminWritten = row({ id: 'a', slug: null, title: 'Écrit à la main' });
    expect(planHelpSync([], [gone, adminWritten], identity)).toEqual([{ kind: 'retire', id: 'g', slug: 'ancien-article' }]);
  });
  it('compares the SANITISED body, so a stored article is not rewritten on every boot', () => {
    const sanitize = (html: string) => html.replace(/<script>.*?<\/script>/g, '');
    const source = { ...src, body: `${src.body}<script>x</script>` };
    const stored = row({ slug: src.slug, title: src.title, summary: src.summary, body: src.body, category: src.category, sortOrder: src.order });
    expect(planHelpSync([source], [stored], sanitize)).toEqual([]);
  });
});
