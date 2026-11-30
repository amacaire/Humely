import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HELP_ARTICLES } from '../../../../api/src/knowledge-base/help-center/content';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Every contextual "Guide : …" link of the app points to an article the repository publishes — renaming or removing one fails here. */
describe('contextual help links', () => {
  const slugs = new Set(HELP_ARTICLES.map((a) => a.slug));
  const links = [...sources(join(__dirname, '../../app')), ...sources(join(__dirname, '..'))].flatMap((file) =>
    // Written on a <HelpLink>, or declared in the settings navigation model (settings-nav.ts), which the layout turns into one.
    [...readFileSync(file, 'utf8').matchAll(/(?:<HelpLink\s+slug="|help: \{ slug: ')([^"']+)["']/g)].map((m) => ({ file, slug: m[1] })));

  it('exist on the key screens', () => {
    expect(links.length).toBeGreaterThanOrEqual(8);
  });
  it.each(links.map((l) => [l.slug, l.file]))('%s exists (%s)', (slug) => {
    expect(slugs.has(slug)).toBe(true);
  });
});

function routePatterns(dir: string, prefix = ''): RegExp[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (!statSync(path).isDirectory()) return name === 'page.tsx' ? [new RegExp(`^${prefix || '/'}$`)] : [];
    if (name.startsWith('(') && name.endsWith(')')) return routePatterns(path, prefix); // route group: not in the URL
    const segment = name.startsWith('[') ? '[^/]+' : name.replace(/[.*+?^${}()|\\]/g, '\\$&');
    return routePatterns(path, `${prefix}/${segment}`);
  });
}

/** An article that sends the reader to a screen that does not exist is wrong documentation — caught here, not by a customer. */
describe('in-app links of the help articles', () => {
  const routes = routePatterns(join(__dirname, '../../app'));
  const links = HELP_ARTICLES.flatMap((a) => [...a.body.matchAll(/href="(\/[^"]*)"/g)].map((m) => ({ slug: a.slug, path: m[1].split(/[?#]/)[0] })));
  it.each(links.map((l) => [l.path, l.slug]))('%s exists (in %s)', (path) => {
    expect(routes.some((r) => r.test(path))).toBe(true);
  });
});
