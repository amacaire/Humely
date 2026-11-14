import type { CourseItem, KeyPointItem, SecurityTipItem, SlideItem, SummaryItem } from './course-content';

// The studio's "Texte" content: ONE content for the author, five styles. Underneath they stay the four types they always were (a slide, a key point, a security tip,
// a summary) — nothing in saved courses changes; switching the style only converts between those shapes, keeping the title and the text.

export const TEXT_STYLES = ['normal', 'retain', 'tip', 'attention', 'recap'] as const;
export type TextStyle = (typeof TEXT_STYLES)[number];
export const TEXT_STYLE_LABEL: Record<TextStyle, string> = { normal: 'Texte', retain: 'Point à retenir', tip: 'Conseil sécurité', attention: 'Point d’attention', recap: 'Récapitulatif' };
export const TEXT_STYLE_HINT: Record<TextStyle, string> = {
  normal: 'Du texte libre, avec mise en forme, listes, images et encadrés.',
  retain: 'Une idée à retenir, énoncée en une phrase, avec son application concrète.',
  tip: 'Un conseil de sécurité à appliquer, en une phrase et son explication.',
  attention: 'Un risque ou une erreur à éviter, mis en évidence.',
  recap: 'Quelques points à garder en tête, en liste numérotée.',
};

export type TextItem = SlideItem | KeyPointItem | SecurityTipItem | SummaryItem;
export const isTextItem = (item: CourseItem): item is TextItem => item.type === 'SLIDE' || item.type === 'KEY_POINT' || item.type === 'SECURITY_TIP' || item.type === 'SUMMARY';

export function styleOf(item: TextItem): TextStyle {
  switch (item.type) {
    case 'SLIDE': return 'normal';
    case 'KEY_POINT': return item.tone === 'warning' ? 'attention' : 'retain';
    case 'SECURITY_TIP': return 'tip';
    case 'SUMMARY': return 'recap';
  }
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '\'', '&nbsp;': ' ' };
const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The lines of text of a slide's HTML: one per paragraph, list item or heading, tags gone. */
export function htmlToLines(html: string): string[] {
  return html
    .replace(/<\/(p|li|h[1-6]|blockquote|div)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity] ?? entity)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** True when converting this slide to a plain-text style throws something away that the author formatted (a list, an image, a link, a heading, a box, emphasis). */
export function slideHasFormatting(html: string): boolean {
  return /<(ul|ol|img|a|h[1-6]|blockquote|b|strong|i|em|u)\b/i.test(html);
}

const MAX_BODY = 2000;
const MAX_POINT = 300;
const MAX_POINTS = 12;

function textOf(item: TextItem): { title: string; lines: string[] } {
  switch (item.type) {
    case 'SLIDE': return { title: item.title, lines: htmlToLines(item.content) };
    case 'KEY_POINT': case 'SECURITY_TIP': return { title: item.title, lines: item.body.split('\n').map((l) => l.trim()).filter(Boolean) };
    case 'SUMMARY': return { title: item.title, lines: item.points.map((p) => p.trim()).filter(Boolean) };
  }
}

export type TextConversion = { item: TextItem; /** Something the author wrote or formatted could not be kept (formatting, or text beyond what the new style holds). */ lossy: boolean };

/** The same content in another style: id, title and text kept as far as the new style can hold them. Never changes anything when the style is the current one. */
export function convertTextStyle(item: TextItem, style: TextStyle): TextConversion {
  if (styleOf(item) === style) return { item, lossy: false };
  const { title, lines } = textOf(item);
  let lossy = item.type === 'SLIDE' && slideHasFormatting(item.content);
  switch (style) {
    case 'normal': {
      const html = item.type === 'SUMMARY' ? `<ol>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ol>` : lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('');
      return { item: { id: item.id, type: 'SLIDE', title, content: html }, lossy: false };
    }
    case 'recap': {
      const points = lines.map((l) => (l.length > MAX_POINT ? `${l.slice(0, MAX_POINT - 1).trimEnd()}…` : l));
      if (points.length > MAX_POINTS || lines.some((l) => l.length > MAX_POINT)) lossy = true;
      return { item: { id: item.id, type: 'SUMMARY', title, points: points.slice(0, MAX_POINTS) }, lossy };
    }
    default: {
      const joined = lines.join('\n');
      if (joined.length > MAX_BODY) lossy = true;
      const body = joined.slice(0, MAX_BODY);
      if (style === 'tip') return { item: { id: item.id, type: 'SECURITY_TIP', title, body }, lossy };
      return { item: { id: item.id, type: 'KEY_POINT', title, body, ...(style === 'attention' ? { tone: 'warning' as const } : {}) }, lossy };
    }
  }
}
