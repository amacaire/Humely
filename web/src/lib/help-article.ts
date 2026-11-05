/** A help-centre article as GET /help-center returns it (in reading order: categories, then their own order). */
export type HelpArticle = { id: string; slug: string | null; title: string; category: string; summary: string | null; body: string; createdAt: string; updatedAt: string };

/** The readable link of an article: its slug when it has one (repository articles), its id otherwise. */
export const articleHref = (a: Pick<HelpArticle, 'id' | 'slug'>) => `/help/${a.slug ?? a.id}`;

/** The anchor of a category's section on the help home (/help#theme-…), the target of an article's breadcrumb. */
export const categoryAnchor = (category: string) =>
  `theme-${category.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
