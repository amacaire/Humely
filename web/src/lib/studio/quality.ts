import { flattenLayers } from './doc-ops';
import { documentStrings, unknownVariablesIn } from './variables';
import { ASSET_REF, type ColumnsBlock, type LeafBlock, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';

// The Studio's quality checks, as one pure function: contrast, text alternatives, links, structure, and the few things that are
// specific to a sign-in simulation page or to an e-mail. Each finding names the block it is about so the panel can select it.
// These are REAL checks of the document — they say nothing about how a particular mail client will render it.

export type Severity = 'error' | 'warning' | 'info';
/** A one-click correction the panel can offer: `link-variable` puts {{link}} in a dead button, `regenerate-text` rebuilds the text version, `open-settings` jumps to the e-mail settings. */
export type FindingFix = { id: 'link-variable' | 'regenerate-text' | 'open-settings'; label: string };
export type Finding = { id: string; severity: Severity; message: string; blockId?: string; fix?: FindingFix };
export type QualityContext = { kind: 'page' | 'email'; subject?: string; /** E-mail only: whether the text version follows the blocks, was written by hand, or has fallen behind them. */ plainTextState?: 'auto' | 'manual' | 'stale' };

// --- colour maths (WCAG 2.x relative luminance) ---------------------------------------------------------------------------

const NAMED: Record<string, [number, number, number]> = {
  white: [255, 255, 255], black: [0, 0, 0], red: [255, 0, 0], green: [0, 128, 0], blue: [0, 0, 255], gray: [128, 128, 128], grey: [128, 128, 128],
  yellow: [255, 255, 0], orange: [255, 165, 0], purple: [128, 0, 128], transparent: [255, 255, 255],
};

/** `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()` or a basic colour name → [r, g, b]; anything else is "unknown" (null), never guessed. */
export function parseColor(input: string | null | undefined): [number, number, number] | null {
  if (!input) return null;
  const value = input.trim().toLowerCase();
  if (NAMED[value]) return NAMED[value];
  const hex = /^#([0-9a-f]{3,8})$/.exec(value);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(value);
  return rgb ? [Math.min(255, +rgb[1]), Math.min(255, +rgb[2]), Math.min(255, +rgb[3])] : null;
}

const channel = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]: [number, number, number]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** WCAG contrast ratio between two colours, 1 (none) to 21 (black on white); null when either colour is unknown. */
export function contrastRatio(foreground: string | null | undefined, background: string | null | undefined): number | null {
  const f = parseColor(foreground);
  const b = parseColor(background);
  if (!f || !b) return null;
  const [l1, l2] = [luminance(f), luminance(b)].sort((x, y) => y - x);
  return Math.round(((l1 + 0.05) / (l2 + 0.05)) * 100) / 100;
}

// --- the checks -----------------------------------------------------------------------------------------------------------

type Located = { block: LeafBlock | ColumnsBlock; columnBackground: string | null };

function leaves(doc: TemplateBlockDocument): { leaf: LeafBlock; behind: string }[] {
  const card = doc.designTokens.cardBackgroundColor;
  const page = doc.designTokens.backgroundColor;
  const out: { leaf: LeafBlock; behind: string }[] = [];
  for (const top of doc.blocks) {
    if (top.type === 'COLUMNS') {
      top.props.columns.forEach((col, c) => col.forEach((leaf) => out.push({ leaf, behind: leaf.container.backgroundColor ?? top.props.columnStyles?.[c]?.backgroundColor ?? top.container.backgroundColor ?? card ?? page })));
    } else out.push({ leaf: top, behind: top.container.backgroundColor ?? card ?? page });
  }
  return out;
}

const isLarge = (fontSize: number, bold: boolean) => fontSize >= 24 || (fontSize >= 18.66 && bold);
const hasLinkVariable = (href: string) => /\{\{\s*link\s*\}\}/.test(href);

export function checkQuality(doc: TemplateBlockDocument, ctx: QualityContext): Finding[] {
  const out: Finding[] = [];
  const add = (id: string, severity: Severity, message: string, blockId?: string, fix?: FindingFix) => out.push({ id: blockId ? `${id}:${blockId}` : id, severity, message, blockId, ...(fix ? { fix } : {}) });
  const all = leaves(doc);

  if (doc.blocks.length === 0) add('empty', 'error', 'Le document est vide : ajoutez au moins un bloc.');

  for (const { leaf, behind } of all) {
    const p = leaf.props as Record<string, unknown>;
    if (leaf.type === 'LIST' || leaf.type === 'QUOTE' || leaf.type === 'TABLE') {
      const empty = leaf.type === 'LIST' ? leaf.props.items.every((i) => !i.trim()) : leaf.type === 'QUOTE' ? !leaf.props.text.trim() : leaf.props.rows.every((r) => r.every((c) => !c.trim()));
      if (empty) add('empty-text', 'warning', 'Ce bloc est vide.', leaf.id);
      const ratio = contrastRatio(leaf.props.color, behind);
      if (ratio !== null && ratio < 4.5 && !empty) add('contrast', ratio < 3 ? 'error' : 'warning', `Contraste insuffisant (${ratio}:1, 4.5:1 requis) : ce texte sera difficile à lire.`, leaf.id);
      if (leaf.props.fontSize < 12 && !empty) add('small-text', 'warning', `Texte très petit (${leaf.props.fontSize} px) : illisible sur mobile.`, leaf.id);
    }
    if (leaf.type === 'HEADING' || leaf.type === 'TEXT') {
      const text = leaf.props.text;
      if (!text.trim()) add('empty-text', 'warning', 'Ce bloc de texte est vide.', leaf.id);
      const ratio = contrastRatio(leaf.props.color, behind);
      const min = isLarge(leaf.props.fontSize, leaf.props.bold) ? 3 : 4.5;
      if (ratio !== null && ratio < min && text.trim()) add('contrast', ratio < 3 ? 'error' : 'warning', `Contraste insuffisant (${ratio}:1, ${min}:1 requis) : ce texte sera difficile à lire.`, leaf.id);
      if (leaf.props.fontSize < 12 && text.trim()) add('small-text', 'warning', `Texte très petit (${leaf.props.fontSize} px) : illisible sur mobile.`, leaf.id);
    }
    if (leaf.type === 'BUTTON') {
      const ratio = contrastRatio(leaf.props.textColor, leaf.props.backgroundColor);
      if (ratio !== null && ratio < 4.5) add('contrast', ratio < 3 ? 'error' : 'warning', `Contraste du bouton insuffisant (${ratio}:1, 4.5:1 requis).`, leaf.id);
      if (!leaf.props.text.trim()) add('empty-button', 'error', 'Ce bouton n’a pas de libellé.', leaf.id);
      if (ctx.kind === 'email' && leaf.props.href === '#') add('dead-link', 'warning', 'Ce bouton ne mène nulle part (« # »). Utilisez {{link}} pour la page de la campagne.', leaf.id, { id: 'link-variable', label: 'Utiliser {{link}}' });
    }
    if (leaf.type === 'LINKS') {
      const ratio = contrastRatio(leaf.props.color, behind);
      if (ratio !== null && ratio < 4.5) add('contrast', 'warning', `Contraste des liens insuffisant (${ratio}:1).`, leaf.id);
    }
    if (leaf.type === 'IMAGE') {
      const src = String(p.src ?? '');
      if (!src) add('missing-image', 'warning', 'Ce bloc image n’a pas encore d’image.', leaf.id);
      else {
        if (!String(p.alt ?? '').trim()) add('missing-alt', ctx.kind === 'email' ? 'warning' : 'info', ctx.kind === 'email' ? 'Image sans texte alternatif : elle sera invisible quand les images sont bloquées.' : 'Image sans texte alternatif (accessibilité).', leaf.id);
        const width = Number(p.width ?? 0);
        if (ctx.kind === 'email' && width > doc.designTokens.contentWidth) add('wide-image', 'warning', `Image de ${width} px dans un message de ${doc.designTokens.contentWidth} px : elle sera réduite, ou débordera dans certains clients.`, leaf.id);
        if (ctx.kind === 'email' && src.startsWith('data:')) add('inline-image', 'warning', 'Image intégrée au message : Gmail et Outlook la bloquent. Importez-la dans la bibliothèque de ressources.', leaf.id);
        if (!ASSET_REF.test(src) && !src.startsWith('data:') && !src.startsWith('https://') && !src.startsWith('{{')) add('bad-image', 'error', 'Adresse d’image non valide.', leaf.id);
      }
    }
  }

  const headings = all.filter((x) => x.leaf.type === 'HEADING');
  if (ctx.kind === 'page' && headings.length === 0 && doc.blocks.length > 0) add('no-heading', 'info', 'Aucun titre : une page de connexion en a presque toujours un.');
  const h1 = headings.filter((x) => x.leaf.type === 'HEADING' && x.leaf.props.level === 1);
  if (h1.length > 1) add('many-h1', 'warning', 'Plusieurs titres de niveau 1 : gardez-en un seul.', h1[1].leaf.id);

  if (ctx.kind === 'page') {
    const hasField = all.some((x) => x.leaf.type === 'CREDENTIALS' || x.leaf.type === 'OTP');
    const hasButton = all.some((x) => x.leaf.type === 'BUTTON');
    const hasSso = all.some((x) => x.leaf.type === 'SSO');
    if (hasField && !hasButton) add('no-submit', 'error', 'Il y a des champs mais aucun bouton : le visiteur ne pourra pas « valider », et le parcours de sensibilisation ne se déclenchera jamais.');
    if (!hasField && !hasSso && doc.blocks.length > 0) add('no-fields', 'info', 'Aucun champ de connexion : ce n’est pas une page de connexion.');
    if (hasSso && !hasField && !hasButton) add('sso-only', 'info', 'Seuls des boutons de connexion externe : cliquer dessus mène à la page de sensibilisation.');
    if (doc.designTokens.contentWidth > 560 && all.some((x) => x.leaf.type === 'CREDENTIALS')) add('wide-form', 'info', 'Formulaire très large : une carte de 360 à 480 px est plus crédible sur une page de connexion.');
  } else {
    if (!ctx.subject?.trim()) add('no-subject', 'error', 'L’objet du message est vide.');
    else if (ctx.subject.length > 78) add('long-subject', 'warning', `Objet de ${ctx.subject.length} caractères : il sera coupé sur mobile (≈ 60 à 78 conseillés).`);
    const hasLink = all.some((x) => (x.leaf.type === 'BUTTON' && hasLinkVariable(x.leaf.props.href)) || (x.leaf.type === 'IMAGE' && hasLinkVariable(String((x.leaf.props as { href?: string | null }).href ?? ''))) || (x.leaf.type === 'LINKS' && x.leaf.props.links.some((l) => hasLinkVariable(l.href))) || (x.leaf.type === 'DOCUMENT' && hasLinkVariable(x.leaf.props.href)) || (x.leaf.type === 'SSO' && hasLinkVariable(x.leaf.props.href)));
    if (!hasLink && doc.blocks.length > 0) add('no-simulation-link', 'error', 'Aucun lien {{link}} : sans lui, personne ne peut cliquer et la campagne ne mesure rien.');
    if (doc.designTokens.contentWidth > 640) add('wide-mail', 'warning', `Largeur de ${doc.designTokens.contentWidth} px : au-delà de 640 px, un e-mail est tronqué dans de nombreux clients.`);
    const preheader = (doc as { preheader?: string }).preheader;
    if (!preheader?.trim()) add('no-preheader', 'info', 'Pas de texte d’aperçu (préheader) : le client affichera le début du contenu à la place.', undefined, { id: 'open-settings', label: 'Ouvrir les réglages' });
    else if (preheader.length > 150) add('long-preheader', 'info', `Texte d’aperçu de ${preheader.length} caractères : seuls les 40 à 130 premiers sont en général affichés.`, undefined, { id: 'open-settings', label: 'Ouvrir les réglages' });
    // A placeholder the renderer does not know is delivered as literal `{{text}}`: that is never intended.
    const flagged = new Set<string>();
    for (const { text, blockId } of documentStrings(doc, [ctx.subject ?? ''])) {
      for (const bad of unknownVariablesIn(text)) {
        const key = `${bad}:${blockId ?? ''}`;
        if (flagged.has(key)) continue;
        flagged.add(key);
        add(`unknown-variable-${bad}`, 'error', `Variable inconnue ${bad} : elle apparaîtrait telle quelle dans le message. Choisissez-en une dans la liste des variables.`, blockId);
      }
    }
    if (ctx.plainTextState === 'stale') add('stale-text', 'warning', 'La version texte écrite à la main ne suit plus le contenu des blocs : elle risque de dire autre chose que le message.', undefined, { id: 'regenerate-text', label: 'Régénérer la version texte' });
  }

  if (ctx.kind === 'page' && doc.designTokens.contentWidth < 320) add('narrow', 'warning', 'Largeur de contenu inférieure à 320 px.');
  // Findings sorted by gravity, stable inside a level.
  const rank = { error: 0, warning: 1, info: 2 } as const;
  return out.map((f, i) => ({ f, i })).sort((a, b) => rank[a.f.severity] - rank[b.f.severity] || a.i - b.i).map((x) => x.f);
}

/** Total blocks without any finding of gravity ≥ warning — the figure the header badge shows. */
export function qualitySummary(findings: Finding[]) {
  return { errors: findings.filter((f) => f.severity === 'error').length, warnings: findings.filter((f) => f.severity === 'warning').length, infos: findings.filter((f) => f.severity === 'info').length };
}

export const _internals = { leaves, flattenLayers };
export type { Located, TemplateBlock };
