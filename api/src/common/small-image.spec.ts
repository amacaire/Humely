import { MAX_SMALL_IMAGE_BYTES, parseSmallImageDataUrl } from './small-image';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(32, 3)]);
const url = (mime: string, b: Buffer) => `data:${mime};base64,${b.toString('base64')}`;

describe('small image validation (organisation logo, personal avatar)', () => {
  it.each([['image/png', PNG], ['image/jpeg', JPEG], ['image/webp', WEBP]] as const)('accepts a real %s', (mime, bytes) => {
    expect(parseSmallImageDataUrl(url(mime, bytes))).toMatchObject({ ok: true, mime });
  });
  it('refuses SVG (script and external references) whatever the wrapper', () => {
    expect(parseSmallImageDataUrl(`data:image/svg+xml;base64,${Buffer.from('<svg onload="alert(1)"/>').toString('base64')}`)).toMatchObject({ ok: false });
    expect(parseSmallImageDataUrl(url('image/png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))).toMatchObject({ ok: false });
  });
  it('refuses a file whose bytes do not match its declared format', () => {
    expect(parseSmallImageDataUrl(url('image/png', JPEG))).toMatchObject({ ok: false });
    expect(parseSmallImageDataUrl(url('image/jpeg', Buffer.from('not an image at all, just text')))).toMatchObject({ ok: false });
  });
  it('refuses oversized images', () => {
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_SMALL_IMAGE_BYTES, 9)]);
    expect(parseSmallImageDataUrl(url('image/png', big))).toMatchObject({ ok: false });
    expect(parseSmallImageDataUrl('data:image/png;base64,' + 'A'.repeat(200_000))).toMatchObject({ ok: false });
  });
  it('refuses non-data-URLs, remote URLs, javascript: and garbage', () => {
    for (const bad of ['https://evil.example/logo.png', 'javascript:alert(1)', 'data:text/html;base64,PGgxPg==', 'data:image/png;base64,***', '', null, 42, {}]) expect(parseSmallImageDataUrl(bad)).toMatchObject({ ok: false });
  });
});
