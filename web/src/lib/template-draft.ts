import type { TemplateBlockDocument } from './template-blocks';

// A per-viewer, browser-local safety net for the visual editor — never synced to the server, never
// read back by anything except this same browser's own next visit. Every call is wrapped so a
// private-browsing tab, a full quota, or storage disabled outright degrades to "no draft found /
// nothing saved" instead of throwing — this is a convenience, never something the editor depends on
// to function.

function draftKey(storageId: string) {
  return `humely:template-draft:${storageId}`;
}

export function loadDraft(storageId: string): TemplateBlockDocument | null {
  try {
    const raw = window.localStorage.getItem(draftKey(storageId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.version === 1 && Array.isArray(parsed.blocks) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDraft(storageId: string, doc: TemplateBlockDocument) {
  try {
    window.localStorage.setItem(draftKey(storageId), JSON.stringify(doc));
  } catch {
    // See module comment.
  }
}

/** Called by the "new"/edit pages once their own save mutation succeeds — the local draft's only
 * purpose was to survive an accidental tab close before that point; keeping it around afterwards
 * would just make the "restaurer un brouillon ?" banner re-offer already-saved content later. */
export function clearDraft(storageId: string) {
  try {
    window.localStorage.removeItem(draftKey(storageId));
  } catch {
    // See module comment.
  }
}
