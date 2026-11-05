import sharp from 'sharp';
import { AVATAR_SIZE, reencodeAvatar } from './avatar-image';

const dataUrl = (mime: string, bytes: Buffer) => `data:${mime};base64,${bytes.toString('base64')}`;
const png = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: { r: 120, g: 40, b: 200 } } }).png().toBuffer();

describe('reencodeAvatar', () => {
  it('re-encodes a valid image as a fresh 256 × 256 WebP', async () => {
    const result = await reencodeAvatar(dataUrl('image/png', await png(640, 480)));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.dataUrl.startsWith('data:image/webp;base64,')).toBe(true);
    const meta = await sharp(Buffer.from(result.dataUrl.split(',')[1], 'base64')).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', AVATAR_SIZE, AVATAR_SIZE]);
  });

  it('drops anything appended to a real image (a polyglot does not survive)', async () => {
    const payload = Buffer.from('<html><script>alert(1)</script></html>');
    const result = await reencodeAvatar(dataUrl('image/png', Buffer.concat([await png(64, 64), payload])));
    expect(result.ok).toBe(true);
    if (result.ok) expect(Buffer.from(result.dataUrl.split(',')[1], 'base64').includes(payload)).toBe(false);
  });

  it('refuses a file whose first bytes say PNG but that does not decode as one', async () => {
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('<html><script>alert(1)</script></html>')]);
    expect(await reencodeAvatar(dataUrl('image/png', fake))).toEqual({ ok: false, error: 'Cette image est illisible ou abîmée : choisissez-en une autre.' });
  });

  it('keeps the existing format, signature and size checks', async () => {
    expect((await reencodeAvatar('data:image/svg+xml;base64,PHN2Zy8+')).ok).toBe(false);
    expect((await reencodeAvatar(dataUrl('image/jpeg', await png(8, 8)))).ok).toBe(false); // a PNG labelled JPEG
  });
});
