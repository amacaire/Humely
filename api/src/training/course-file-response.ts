import type { Response } from 'express';
import type { CourseFileHandle } from './course-file.service';

/** Streams a course file (with Range support, so a video can be sought). The type is the one validated at upload, never guessed from a
 * name; `nosniff` keeps the browser from reinterpreting it; nothing is cached by a shared cache (the link is personal). */
export function sendCourseFile(res: Response, file: CourseFileHandle, download: boolean): void {
  const ascii = file.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  res.set({
    'Content-Type': file.mime,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
  });
  res.sendFile(file.path, { acceptRanges: true, cacheControl: false, dotfiles: 'allow' });
}
