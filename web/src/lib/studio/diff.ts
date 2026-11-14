import { flattenLayers } from './doc-ops';
import type { TemplateBlockDocument } from '../template-blocks';

// A plain-language comparison of two versions of a document: what was added, removed or changed, block by block (matched by
// their ids, which survive edits), and whether the page's overall look changed. Used by the version history, so a person can see
// what a restoration would bring back before doing it.

export type DocDiff = { added: string[]; removed: string[]; changed: string[]; lookChanged: boolean; preheaderChanged: boolean; identical: boolean };

const byId = (doc: TemplateBlockDocument) => {
  const map = new Map<string, { label: string; json: string }>();
  const visit = (blocks: TemplateBlockDocument['blocks']) => {
    for (const b of blocks) {
      // A columns block's own style, minus its leaves (they are compared as blocks of their own).
      const own = b.type === 'COLUMNS' ? { ...b, props: { ...b.props, columns: b.props.columns.map((c) => c.map((l) => l.id)) } } : b;
      map.set(b.id, { label: '', json: JSON.stringify(own) });
      if (b.type === 'COLUMNS') b.props.columns.forEach((col) => visit(col));
    }
  };
  visit(doc.blocks);
  for (const layer of flattenLayers(doc)) { const e = map.get(layer.id); if (e) e.label = layer.label; }
  return map;
};

export function diffDocuments(from: TemplateBlockDocument, to: TemplateBlockDocument): DocDiff {
  const a = byId(from);
  const b = byId(to);
  const added = [...b].filter(([id]) => !a.has(id)).map(([, v]) => v.label);
  const removed = [...a].filter(([id]) => !b.has(id)).map(([, v]) => v.label);
  const changed = [...b].filter(([id, v]) => a.has(id) && a.get(id)!.json !== v.json).map(([, v]) => v.label);
  const lookChanged = JSON.stringify(from.designTokens) !== JSON.stringify(to.designTokens);
  const preheaderChanged = (from.preheader ?? '') !== (to.preheader ?? '');
  return { added, removed, changed, lookChanged, preheaderChanged, identical: !added.length && !removed.length && !changed.length && !lookChanged && !preheaderChanged };
}

export function describeDiff(d: DocDiff): string {
  if (d.identical) return 'Identique à la version actuelle.';
  const parts: string[] = [];
  if (d.added.length) parts.push(`${d.added.length} bloc${d.added.length > 1 ? 's' : ''} ajouté${d.added.length > 1 ? 's' : ''}`);
  if (d.removed.length) parts.push(`${d.removed.length} retiré${d.removed.length > 1 ? 's' : ''}`);
  if (d.changed.length) parts.push(`${d.changed.length} modifié${d.changed.length > 1 ? 's' : ''}`);
  if (d.lookChanged) parts.push('apparence générale modifiée');
  if (d.preheaderChanged) parts.push('texte d’aperçu modifié');
  return parts.join(' · ');
}
