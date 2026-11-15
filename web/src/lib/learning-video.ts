import { parseEmbedUrl } from './course-embed';
import type { Locale } from './learning-types';

/**
 * The explainer shown on the reveal page. One video for now (French): it is a constant on purpose, so that a per-organisation or per-language
 * video can replace it later without touching the page. The player address is rebuilt from the video id by the same parser as the course
 * player, i.e. always on the privacy-enhanced domain; nothing is loaded from the video host before the person presses play.
 */
export type ExplainerVideo = { url: string; title: string; author: string; language: Locale };

export const EXPLAINER_VIDEO: ExplainerVideo = {
  url: 'https://www.youtube.com/watch?v=kREWBrQWQZo',
  title: 'Qu’est-ce que le phishing ou hameçonnage ?',
  author: 'FNEGE Médias',
  language: 'fr',
};

/** The iframe address for a click-to-play start, or null when the link is not an accepted video link. The player's own language follows the page. */
export function playerSrc(video: ExplainerVideo, locale: Locale): string | null {
  const embed = parseEmbedUrl(video.url);
  if (!embed || embed.provider !== 'youtube') return null;
  const params = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1', hl: locale });
  return `${embed.embedUrl}?${params.toString()}`;
}
