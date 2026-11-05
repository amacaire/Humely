import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { HelpArticle } from '../../../lib/help-article';

// Minimal render tests of the help centre (no browser): the pages are rendered to HTML with their data already in the query
// cache, exactly as React Query would hold it after the API answered. Navigation, session and API calls are stubbed.
vi.mock('next/navigation', () => ({
  useParams: () => ({ articleId: 'securiser-compte' }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/help',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: unknown }) => createElement('a', { href, ...rest }, children as never) }));
vi.mock('../../../lib/auth-context', () => ({ useAuth: () => ({ user: { email: 'moi@example.com' } }) }));
vi.mock('../../../lib/api', () => ({ apiFetch: vi.fn(() => new Promise(() => {})), HttpError: class extends Error {} }));

const article = (over: Partial<HelpArticle>): HelpArticle => ({ id: over.slug ?? 'x', slug: null, title: 'Titre', category: 'Prise en main', summary: 'Résumé', body: '<p>Texte</p>', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-24T00:00:00Z', ...over });
const ARTICLES = [
  article({ slug: 'demarrer-avec-humely', title: 'Démarrer avec Humely' }),
  article({ slug: 'configurer-serveur-envoi', title: 'Configurer le serveur d’envoi (SMTP)' }),
  article({ slug: 'securiser-compte', title: 'Sécuriser votre compte', category: 'Compte & sécurité', body: '<h2>Activer la MFA</h2><p>a</p><h2>Mot de passe oublié</h2><p>b</p><h2>Corriger une adresse</h2><p>c</p>' }),
];

function render(element: ReturnType<typeof createElement>, seed: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed(client);
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, element));
}

describe('/help (render)', () => {
  it('lists every guide by theme, "Prise en main" first with its overview then its numbered steps, and a way to reach the team', async () => {
    const { default: HelpCenterPage } = await import('./page');
    const html = render(createElement(HelpCenterPage), (c) => c.setQueryData(['help-center'], ARTICLES));
    expect(html).toContain('<h1');
    expect(html).toContain('Dans l’ordre, jusqu’à votre première simulation.');
    expect(html.indexOf('Démarrer avec Humely')).toBeLessThan(html.indexOf('Configurer le serveur'));
    expect(html).toMatch(/<ol>.*>1<\/span><span>Configurer le serveur d’envoi \(SMTP\)<\/span>/);
    expect(html).toContain('href="/help/demarrer-avec-humely"');
    expect(html).toContain('id="theme-compte-securite"');
    expect(html.indexOf('Prise en main')).toBeLessThan(html.indexOf('Compte &amp; sécurité'));
    expect(html).not.toContain('Derniers articles');
    expect(html).toContain('Contacter l’équipe');
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-label="Rechercher dans le centre d’aide"');
  });

  it('renders an article with its update date, its table of contents, the feedback question and the support link', async () => {
    const { default: HelpArticlePage } = await import('./[articleId]/page');
    const html = render(createElement(HelpArticlePage), (c) => {
      c.setQueryData(['help-center', 'securiser-compte'], { ...ARTICLES[2], myFeedback: null });
      c.setQueryData(['help-center'], ARTICLES);
    });
    expect(html).toContain('<h1');
    expect(html).toContain('Sécuriser votre compte');
    expect(html).toMatch(/Mis à jour le <time dateTime="2026-10-24T00:00:00Z">24 octobre 2026<\/time>/);
    expect(html).toContain('Sur cette page');
    expect(html).toContain('href="#mot-de-passe-oublie"');
    expect(html).toContain('aria-label="Fil d’Ariane"');
    expect(html).toContain('href="/help#theme-compte-securite"');
    expect(html).toContain('id="mot-de-passe-oublie"');
    expect(html).toContain('Cet article vous a-t-il aidé ?');
    expect(html).toContain('Poser une question à l’équipe');
  });
});
