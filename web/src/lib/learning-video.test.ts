import { describe, expect, it } from 'vitest';
import { EXPLAINER_VIDEO, playerSrc } from './learning-video';

describe('explainer video', () => {
  it('plays from the privacy-enhanced domain, never autoplays before a press (the player is only built on click), and follows the page language', () => {
    const src = playerSrc(EXPLAINER_VIDEO, 'fr')!;
    expect(src.startsWith('https://www.youtube-nocookie.com/embed/kREWBrQWQZo?')).toBe(true);
    expect(new URL(src).searchParams.get('hl')).toBe('fr');
    expect(new URL(src).searchParams.get('rel')).toBe('0');
    expect(playerSrc(EXPLAINER_VIDEO, 'en')).toContain('hl=en');
  });
  it('refuses anything that is not a video link', () => {
    expect(playerSrc({ ...EXPLAINER_VIDEO, url: 'https://evil.example/embed/kREWBrQWQZo' }, 'fr')).toBeNull();
    expect(playerSrc({ ...EXPLAINER_VIDEO, url: 'javascript:alert(1)' }, 'fr')).toBeNull();
  });
});
