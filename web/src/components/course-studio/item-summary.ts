import { QUESTION_KIND_LABEL, type CourseItem } from '../../lib/course-content';

// What a content card says under its title: one factual line drawn from the content itself, so the plan can be read without opening anything.
// Nothing here is invented: a count, a kind, the beginning of the text — and nothing at all when the content is still empty.

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const excerpt = (text: string, max = 140) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text);

export function itemSummary(item: CourseItem): string {
  switch (item.type) {
    case 'SLIDE': return excerpt(plain(item.content));
    case 'KEY_POINT': case 'SECURITY_TIP': return excerpt(plain(item.body));
    case 'CHECKLIST': { const n = item.items.filter((l) => l.trim()).length; return n ? plural(n, 'vérification', 'vérifications') : ''; }
    case 'SUMMARY': { const n = item.points.filter((l) => l.trim()).length; return n ? plural(n, 'point à retenir', 'points à retenir') : ''; }
    case 'QUESTION': {
      const options = item.options.filter((o) => o.text.trim()).length;
      if (options === 0) return QUESTION_KIND_LABEL[item.kind];
      return item.kind === 'ORDERING'
        ? `${QUESTION_KIND_LABEL[item.kind]} · ${plural(options, 'étape', 'étapes')}`
        : `${QUESTION_KIND_LABEL[item.kind]} · ${plural(options, 'réponse', 'réponses')}, ${plural(item.correctOptionIds.length, 'bonne', 'bonnes')}`;
    }
    case 'EMAIL_HOTSPOT': return item.zones.length ? plural(item.zones.length, 'indice à repérer', 'indices à repérer') : '';
    case 'INBOX_INVESTIGATION': return item.emails.length ? plural(item.emails.length, 'message dans la boîte', 'messages dans la boîte') : '';
    case 'SCENARIO': return item.steps.length ? plural(item.steps.length, 'étape', 'étapes') : '';
    case 'MATCHING_GAME': return item.cards.length ? plural(item.cards.length, 'carte', 'cartes') : '';
    case 'ASSOCIATION': return item.pairs.length ? plural(item.pairs.length, 'paire à relier', 'paires à relier') : '';
    case 'PASSWORD_SIMULATOR': return excerpt(plain(item.intro));
    case 'ENGAGEMENT': return excerpt(plain(item.statement));
    case 'DOCUMENT': return item.fileName || excerpt(plain(item.description));
    case 'VIDEO': return item.source === 'embed' ? (item.embedUrl ? 'Vidéo en ligne' : '') : item.assetId ? 'Fichier vidéo' : '';
  }
}

/** The family a content belongs to, which tints its icon tile: writing, questions, interactive exercises, media. */
export type ItemFamily = 'text' | 'question' | 'exercise' | 'media';
export function itemFamily(item: Pick<CourseItem, 'type'>): ItemFamily {
  switch (item.type) {
    case 'SLIDE': case 'KEY_POINT': case 'SECURITY_TIP': case 'SUMMARY': case 'CHECKLIST': case 'ENGAGEMENT': return 'text';
    case 'QUESTION': return 'question';
    case 'VIDEO': case 'DOCUMENT': return 'media';
    default: return 'exercise';
  }
}
