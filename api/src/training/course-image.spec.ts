import { MAX_COURSE_IMAGE_BYTES, validateCourseImage } from './course-image';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(32, 3)]);
const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(32, 4)]);

describe('course studio image validation', () => {
  it.each([
    ['image/png', 'png', PNG],
    ['image/jpeg', 'jpg', JPEG],
    ['image/webp', 'webp', WEBP],
    ['image/gif', 'gif', GIF],
  ] as const)('accepts a real %s and derives its extension from the bytes, never the filename', (mime, ext, bytes) => {
    expect(validateCourseImage(bytes)).toEqual({ ok: true, mime, ext });
  });

  it('refuses SVG (script and external references) even if named/labelled as a raster format', () => {
    expect(validateCourseImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toMatchObject({ ok: false });
  });

  it('refuses a file whose bytes do not match any supported format', () => {
    expect(validateCourseImage(Buffer.from('not an image at all, just text'))).toMatchObject({ ok: false });
    expect(validateCourseImage(Buffer.alloc(0))).toMatchObject({ ok: false });
  });

  it('refuses oversized images', () => {
    const big = Buffer.concat([PNG, Buffer.alloc(MAX_COURSE_IMAGE_BYTES, 9)]);
    expect(validateCourseImage(big)).toMatchObject({ ok: false });
  });
});
