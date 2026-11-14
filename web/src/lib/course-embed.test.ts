import { describe, expect, it } from 'vitest';
import { formatFileSize, parseEmbedUrl } from './course-embed';

describe('parseEmbedUrl (mirror of the API)', () => {
  it('rebuilds the player address from the video id', () => {
    expect(parseEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(parseEmbedUrl('https://youtu.be/dQw4w9WgXcQ?t=5')?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(parseEmbedUrl('https://vimeo.com/123456789')?.embedUrl).toBe('https://player.vimeo.com/video/123456789');
  });
  it('refuses other hosts, look-alikes, http, credentials and bad ids', () => {
    for (const url of ['https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'http://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://u:p@www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=short', 'https://vimeo.com/abc', 'javascript:alert(1)', 'nope', '']) {
      expect(parseEmbedUrl(url)).toBeNull();
    }
  });
});

describe('formatFileSize', () => {
  it('uses octets, Ko and Mo', () => {
    expect(formatFileSize(500)).toBe('500 octets');
    expect(formatFileSize(2048)).toBe('2 Ko');
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1,5 Mo');
  });
});
