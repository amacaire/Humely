/** Accent-free, lowercase, hyphenated. Never empty: falls back to "formation" so a title of only symbols still yields a usable slug. */
export function slugify(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140)
    .replace(/-+$/g, '');
  return base || 'formation';
}

/** `attempt` 0 is the bare slug; 1 gives `-2`, 2 gives `-3`… (a title alone is never the identifier: uniqueness is per organization). */
export function slugCandidate(base: string, attempt: number): string {
  return attempt === 0 ? base : `${base}-${attempt + 1}`;
}
