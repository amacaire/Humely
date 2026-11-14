import { flattenLayers } from './doc-ops';
import type { TemplateBlock, TemplateBlockDocument } from '../template-blocks';

// A human-readable list of what differs between two versions of a document, property by property — what the assistant's
// suggestion would change, shown BEFORE it is applied. (Unlike diff.ts, which counts blocks, this says "Titre · couleur : #111 → #0f172a".)

export type Change = { scope: string; what: string; from: string; to: string };

const LABEL: Record<string, string> = {
  text: 'texte', color: 'couleur', fontSize: 'taille', align: 'alignement', bold: 'gras', italic: 'italique', underline: 'souligné', lineHeight: 'hauteur de ligne', letterSpacing: 'espacement des lettres', level: 'niveau',
  backgroundColor: 'couleur de fond', textColor: 'couleur du texte', borderRadius: 'arrondi', fullWidth: 'pleine largeur', paddingY: 'hauteur intérieure', paddingX: 'largeur intérieure', thickness: 'épaisseur', height: 'hauteur',
  width: 'largeur', alt: 'texte alternatif', variant: 'type', gap: 'écart', widths: 'proportions', stackOn: 'empilement', valign: 'alignement vertical', buttonColor: 'couleur du bouton', fileName: 'nom du fichier', fileMeta: 'détail',
  buttonText: 'libellé du bouton', usernameLabel: 'libellé 1', usernamePlaceholder: 'exemple 1', passwordLabel: 'libellé 2', passwordPlaceholder: 'exemple 2', label: 'libellé',
  paddingTop: 'marge haute', paddingBottom: 'marge basse', radius: 'arrondi', shadow: 'ombre', borderColor: 'couleur de bordure', borderWidth: 'épaisseur de bordure', maxWidth: 'largeur maximale',
  primaryColor: 'couleur principale', cardBackgroundColor: 'couleur de la carte', fontFamily: 'police', contentWidth: 'largeur du contenu', cardRadius: 'arrondi de la carte', cardShadow: 'ombre de la carte', cardPadding: 'marge de la carte', verticalAlign: 'position verticale', backgroundGradient: 'dégradé',
};

const show = (v: unknown): string => {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'oui' : 'non';
  if (typeof v === 'object') return JSON.stringify(v).replace(/"/g, '');
  const s = String(v);
  return s.length > 60 ? `${s.slice(0, 59)}…` : s;
};

function compare(scope: string, before: Record<string, unknown>, after: Record<string, unknown>, out: Change[]) {
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) out.push({ scope, what: LABEL[key] ?? key, from: show(before[key]), to: show(after[key]) });
  }
}

const blocksById = (doc: TemplateBlockDocument) => new Map<string, TemplateBlock>(flattenLayers(doc).flatMap((n) => {
  const find = (blocks: TemplateBlock[]): TemplateBlock | undefined => blocks.find((b) => b.id === n.id) ?? blocks.flatMap((b) => (b.type === 'COLUMNS' ? b.props.columns.flat() : [])).find((l) => l.id === n.id);
  const b = find(doc.blocks);
  return b ? [[n.id, b] as [string, TemplateBlock]] : [];
}));

export function describeChanges(before: TemplateBlockDocument, after: TemplateBlockDocument): Change[] {
  const out: Change[] = [];
  compare('Page', before.designTokens as unknown as Record<string, unknown>, after.designTokens as unknown as Record<string, unknown>, out);
  const a = blocksById(after);
  const labels = new Map(flattenLayers(after).map((n) => [n.id, n.label.split(' · ')[0]]));
  for (const [id, b] of blocksById(before)) {
    const next = a.get(id);
    if (!next) continue;
    const scope = labels.get(id) ?? 'Bloc';
    const props = (x: TemplateBlock) => (x.type === 'COLUMNS' ? { ...x.props, columns: undefined } : x.props) as Record<string, unknown>;
    compare(scope, props(b), props(next), out);
    compare(scope, b.container as unknown as Record<string, unknown>, next.container as unknown as Record<string, unknown>, out);
  }
  return out;
}
