// Pure module (Jest-testable): the rules of a two-page login journey (a system page that hands over to a second system page).

export type LinkTarget = { id: string; organizationId: string | null; isActive: boolean; nextPageTemplateId: string | null };

/**
 * Why `sourceId` cannot hand over to `target`, in words for the admin — or null when the link is allowed.
 * A journey is exactly two pages: the second never has a next page of its own, and a page that is already someone's second page
 * cannot start a journey of its own.
 */
export function nextPageProblem(sourceId: string, target: LinkTarget | null, sourceIsASecondPage: boolean): string | null {
  if (!target) return 'La page suivante est introuvable.';
  if (target.id === sourceId) return 'Une page ne peut pas être sa propre page suivante.';
  if (target.organizationId !== null) return 'La page suivante doit être une page système, pas une page d’organisation.';
  if (!target.isActive) return 'La page suivante est inactive : activez-la d’abord.';
  if (target.nextPageTemplateId) return 'Cette page a déjà sa propre page suivante : un parcours compte deux pages au plus.';
  if (sourceIsASecondPage) return 'Cette page est déjà la deuxième page d’un autre parcours : un parcours compte deux pages au plus.';
  return null;
}

const hasPassword = (html: string) => /<input\b[^>]*\btype\s*=\s*["']?password/i.test(html);
const hasTextField = (html: string) => /<input\b(?![^>]*\btype\s*=\s*["']?(password|hidden|checkbox|radio|submit|button|image|file))[^>]*>/i.test(html);

/** Things that will probably look wrong but are not forbidden (the HTML is the admin's): shown as a warning when linking. */
export function journeyWarnings(first: { body: string }, second: { body: string }): string[] {
  const out: string[] = [];
  if (hasPassword(first.body)) out.push('La première page contient un champ de mot de passe : en principe elle ne demande que l’adresse e-mail.');
  if (!hasTextField(first.body)) out.push('La première page n’a pas de champ de saisie : l’adresse e-mail ne sera pas retenue pour la deuxième page.');
  if (!hasPassword(second.body)) out.push('La deuxième page n’a pas de champ de mot de passe.');
  return out;
}
