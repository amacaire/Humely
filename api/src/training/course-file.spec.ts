import type { CourseDocument } from './course-content';
import { assetIdsOf, decodeUploadedName, displayFileName, isFileKind, MAX_CAPTIONS_BYTES, MAX_DOCUMENT_BYTES, parseEmbedUrl, validateCourseFile } from './course-file';

const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(16)]);
const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(16)]);

describe('validateCourseFile', () => {
  it('accepts a real PDF, MP4, WebM and WebVTT, by content', () => {
    expect(validateCourseFile('document', pdf)).toEqual({ ok: true, mime: 'application/pdf', ext: 'pdf' });
    expect(validateCourseFile('video', mp4)).toEqual({ ok: true, mime: 'video/mp4', ext: 'mp4' });
    expect(validateCourseFile('video', webm)).toEqual({ ok: true, mime: 'video/webm', ext: 'webm' });
    expect(validateCourseFile('captions', Buffer.from('WEBVTT\n\n00:00.000 --> 00:01.000\nBonjour'))).toEqual({ ok: true, mime: 'text/vtt', ext: 'vtt' });
    expect(validateCourseFile('captions', Buffer.from('\uFEFFWEBVTT\n'))).toMatchObject({ ok: true });
  });
  it('refuses an empty file', () => {
    for (const kind of ['document', 'video', 'captions'] as const) expect(validateCourseFile(kind, Buffer.alloc(0))).toEqual({ ok: false, error: 'Fichier vide.' });
  });
  it('refuses content that is not what the kind promises, whatever the name says', () => {
    expect(validateCourseFile('document', Buffer.from('<html><script>alert(1)</script></html>'))).toMatchObject({ ok: false });
    expect(validateCourseFile('document', Buffer.from('MZ\x90\x00 an executable'))).toMatchObject({ ok: false });
    expect(validateCourseFile('document', mp4)).toMatchObject({ ok: false });
    expect(validateCourseFile('video', pdf)).toMatchObject({ ok: false });
    expect(validateCourseFile('video', Buffer.from('#!/bin/sh\nrm -rf /'))).toMatchObject({ ok: false });
    expect(validateCourseFile('captions', Buffer.from('1\n00:00:00,000 --> 00:00:01,000\nSRT is not WebVTT'))).toMatchObject({ ok: false });
    expect(validateCourseFile('captions', Buffer.from('<script>alert(1)</script>'))).toMatchObject({ ok: false });
  });
  it('enforces a size limit per kind', () => {
    const bigPdf = Buffer.concat([pdf, Buffer.alloc(MAX_DOCUMENT_BYTES)]);
    expect(validateCourseFile('document', bigPdf)).toMatchObject({ ok: false, error: expect.stringContaining('volumineux') });
    const bigVtt = Buffer.concat([Buffer.from('WEBVTT\n'), Buffer.alloc(MAX_CAPTIONS_BYTES)]);
    expect(validateCourseFile('captions', bigVtt)).toMatchObject({ ok: false });
  });
  it('knows its kinds', () => {
    expect(isFileKind('video')).toBe(true);
    expect(isFileKind('image')).toBe(false);
    expect(isFileKind(undefined)).toBe(false);
  });
});

describe('decodeUploadedName', () => {
  it('restores accents the multipart parser read as latin1', () => {
    expect(decodeUploadedName(Buffer.from('Charte sécurité.pdf', 'utf8').toString('latin1'))).toBe('Charte sécurité.pdf');
    expect(decodeUploadedName(Buffer.from('日本語.pdf', 'utf8').toString('latin1'))).toBe('日本語.pdf');
  });
  it('leaves plain names, names already in unicode and genuine latin1 names alone', () => {
    expect(decodeUploadedName('charte.pdf')).toBe('charte.pdf');
    expect(decodeUploadedName('Charte sécurité.pdf')).toBe('Charte sécurité.pdf'); // already unicode: not valid UTF-8 once squeezed to bytes
    expect(decodeUploadedName('日本語.pdf')).toBe('日本語.pdf');
    expect(decodeUploadedName(undefined)).toBe('');
  });
});

describe('displayFileName', () => {
  it('drops any path and control characters, never returns empty', () => {
    expect(displayFileName('C:\\Users\\bob\\charte.pdf', 'x')).toBe('charte.pdf');
    expect(displayFileName('../../etc/passwd', 'x')).toBe('passwd');
    expect(displayFileName('a<b>"c".pdf', 'x')).toBe('abc.pdf');
    expect(displayFileName('\u0000\u0001', 'document.pdf')).toBe('document.pdf');
    expect(displayFileName(undefined, 'document.pdf')).toBe('document.pdf');
  });
  it('shortens a very long name but keeps its extension', () => {
    const name = displayFileName(`${'a'.repeat(300)}.pdf`, 'x');
    expect(name.length).toBe(120);
    expect(name.endsWith('.pdf')).toBe(true);
  });
});

describe('parseEmbedUrl', () => {
  const yt = (id: string) => ({ provider: 'youtube', id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}` });
  it('rebuilds the player address of a YouTube video from its id, whatever the pasted form', () => {
    for (const url of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?t=10', 'https://youtube.com/embed/dQw4w9WgXcQ', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=abc', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ']) {
      expect(parseEmbedUrl(url)).toEqual(yt('dQw4w9WgXcQ'));
    }
  });
  it('rebuilds a Vimeo player address', () => {
    expect(parseEmbedUrl('https://vimeo.com/123456789')).toEqual({ provider: 'vimeo', id: '123456789', embedUrl: 'https://player.vimeo.com/video/123456789' });
    expect(parseEmbedUrl('https://player.vimeo.com/video/123456789?h=abc')).toMatchObject({ provider: 'vimeo', id: '123456789' });
  });
  it('refuses another host, a look-alike, a non-https or credentialed address, a bad id, and non-strings', () => {
    for (const url of ['https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'https://notyoutube.com/watch?v=dQw4w9WgXcQ', 'http://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://user:pw@www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/watch?v="><script>', 'https://www.youtube.com/playlist?list=PL123', 'https://vimeo.com/abc', 'javascript:alert(1)', 'not a url', '']) {
      expect(parseEmbedUrl(url)).toBeNull();
    }
    expect(parseEmbedUrl(42)).toBeNull();
    expect(parseEmbedUrl(undefined)).toBeNull();
  });
});

describe('assetIdsOf', () => {
  const A = '11111111-1111-4111-8111-111111111111';
  const B = '22222222-2222-4222-8222-222222222222';
  const doc = (items: unknown[]): CourseDocument => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items: items as CourseDocument['sections'][0]['items'] }] });
  it('lists documents, uploaded videos and their subtitles once each, and ignores the rest', () => {
    const ids = assetIdsOf(doc([
      { id: 'd', type: 'DOCUMENT', title: '', description: '', assetId: A, fileName: '', fileSize: 0 },
      { id: 'v', type: 'VIDEO', source: 'upload', assetId: B, captionsAssetId: A, embedUrl: '' },
      { id: 'e', type: 'VIDEO', source: 'embed', assetId: B, embedUrl: 'x', captionsAssetId: '' },
      { id: 's', type: 'SLIDE', title: '', content: '' },
    ]));
    expect(ids.sort()).toEqual([A, B].sort());
  });
  it('is empty without any file', () => {
    expect(assetIdsOf(doc([{ id: 'd', type: 'DOCUMENT', title: '', description: '', assetId: '', fileName: '', fileSize: 0 }]))).toEqual([]);
  });
});
