// Pure module (Jest-testable): what a file attached to a course (a document or a video, its subtitles) must be, and which external video
// players a course may embed. Same discipline as course-image.ts: the file's own bytes decide what it is — the client-supplied mimetype and
// filename are never trusted — and nothing here touches the disk or the database.

import type { CourseDocument } from './course-content';

export const FILE_KINDS = ['document', 'video', 'captions'] as const;
export type CourseFileKind = (typeof FILE_KINDS)[number];

export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_CAPTIONS_BYTES = 512 * 1024; // 512 kB
export const MAX_FILE_BYTES = MAX_VIDEO_BYTES;

export const FILE_LIMITS: Record<CourseFileKind, number> = { document: MAX_DOCUMENT_BYTES, video: MAX_VIDEO_BYTES, captions: MAX_CAPTIONS_BYTES };

export type CourseFileValidation = { ok: true; mime: string; ext: string } | { ok: false; error: string };

const KIND_LABEL: Record<CourseFileKind, string> = { document: 'document', video: 'vidéo', captions: 'fichier de sous-titres' };

export function isFileKind(value: unknown): value is CourseFileKind {
  return typeof value === 'string' && (FILE_KINDS as readonly string[]).includes(value);
}

/** Refuses an empty or oversized file, and anything whose content is not really what the kind promises: a PDF starts with `%PDF-`, an MP4 has
 * an `ftyp` box, a WebM starts with the EBML header, WebVTT subtitles start with `WEBVTT`. Executables, scripts, HTML and office macros all fail. */
export function validateCourseFile(kind: CourseFileKind, bytes: Buffer): CourseFileValidation {
  if (!bytes || bytes.length === 0) return { ok: false, error: 'Fichier vide.' };
  if (bytes.length > FILE_LIMITS[kind]) return { ok: false, error: `Fichier trop volumineux (${Math.round(FILE_LIMITS[kind] / (1024 * 1024) * 10) / 10} Mo maximum pour un ${KIND_LABEL[kind]}).` };
  switch (kind) {
    case 'document':
      if (bytes.subarray(0, 1024).includes('%PDF-')) return { ok: true, mime: 'application/pdf', ext: 'pdf' };
      return { ok: false, error: 'Format non pris en charge : importez un document PDF.' };
    case 'video':
      if (bytes.length > 12 && bytes.subarray(4, 8).toString('latin1') === 'ftyp') return { ok: true, mime: 'video/mp4', ext: 'mp4' };
      if (bytes.length > 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return { ok: true, mime: 'video/webm', ext: 'webm' };
      return { ok: false, error: 'Format non pris en charge : importez une vidéo MP4 ou WebM.' };
    case 'captions': {
      const text = bytes.toString('utf8').replace(/^﻿/, '');
      if (text.startsWith('WEBVTT') && !text.includes('\u0000')) return { ok: true, mime: 'text/vtt', ext: 'vtt' };
      return { ok: false, error: 'Format non pris en charge : importez des sous-titres au format WebVTT (.vtt).' };
    }
  }
}

/** The multipart parser reads a filename's UTF-8 bytes as latin1 ("sécurité" arrives as "sÃ©curitÃ©"): turned back into UTF-8 when the bytes
 * really were UTF-8, left alone otherwise (a name that was latin1 to begin with does not decode to valid UTF-8). */
export function decodeUploadedName(raw: unknown): string {
  const name = String(raw ?? '');
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') || /[^\u0000-\u00ff]/.test(name) ? name : decoded;
}

/** The name shown to people: the uploaded name without any path, control character or markup-looking angle bracket, shortened. Only ever
 * displayed (never used as a path on disk, where files are named by a random id). */
export function displayFileName(raw: unknown, fallback: string): string {
  const base = String(raw ?? '').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>"|?*]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  if (cleaned.length <= 120) return cleaned;
  const dot = cleaned.lastIndexOf('.');
  const ext = dot > 0 && cleaned.length - dot <= 10 ? cleaned.slice(dot) : '';
  return `${cleaned.slice(0, 120 - ext.length)}${ext}`;
}

// --- external video players ---------------------------------------------------------------------------------------------------

export type EmbedProvider = 'youtube' | 'vimeo';
export type ParsedEmbed = { provider: EmbedProvider; id: string; embedUrl: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

/** Accepts a normal address of a YouTube or Vimeo video and returns the privacy-friendly player address the course will embed
 * (youtube-nocookie.com, player.vimeo.com) — rebuilt from the video id alone, never from the pasted text, so what is stored can only ever be
 * a player of one of those two hosts. Anything else (another host, a playlist, a look-alike domain, a non-https address) is refused. */
export function parseEmbedUrl(raw: unknown): ParsedEmbed | null {
  if (typeof raw !== 'string') return null;
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);

  let youtube: string | undefined;
  if (host === 'youtu.be') youtube = parts[0];
  else if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' || host === 'www.youtube-nocookie.com' || host === 'youtube-nocookie.com') {
    if (parts[0] === 'watch') youtube = url.searchParams.get('v') ?? undefined;
    else if (['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '')) youtube = parts[1];
  }
  if (youtube !== undefined) return YOUTUBE_ID.test(youtube) ? { provider: 'youtube', id: youtube, embedUrl: `https://www.youtube-nocookie.com/embed/${youtube}` } : null;

  let vimeo: string | undefined;
  if (host === 'vimeo.com' || host === 'www.vimeo.com') vimeo = parts[0];
  else if (host === 'player.vimeo.com' && parts[0] === 'video') vimeo = parts[1];
  if (vimeo !== undefined) return VIMEO_ID.test(vimeo) ? { provider: 'vimeo', id: vimeo, embedUrl: `https://player.vimeo.com/video/${vimeo}` } : null;
  return null;
}

// --- which uploaded files a course uses ---------------------------------------------------------------------------------------

/** Every uploaded file (by id) the document points at: documents, videos and their subtitles. */
export function assetIdsOf(doc: CourseDocument): string[] {
  const ids: string[] = [];
  for (const item of doc.sections.flatMap((s) => s.items)) {
    if (item.type === 'DOCUMENT' && item.assetId) ids.push(item.assetId);
    if (item.type === 'VIDEO') {
      if (item.source === 'upload' && item.assetId) ids.push(item.assetId);
      if (item.captionsAssetId) ids.push(item.captionsAssetId);
    }
  }
  return [...new Set(ids)];
}
