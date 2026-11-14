import { join } from 'node:path';

// Single source of truth for where runtime-written public files live, so main.ts (static serving)
// and whatever writes them (TrainingService's image upload) never disagree about the path.
export const PUBLIC_DIR = join(__dirname, '..', '..', 'public');
export const UPLOADS_DIR = join(PUBLIC_DIR, 'uploads');
export const COURSE_IMAGES_DIR = join(UPLOADS_DIR, 'course-images');

// Deliberately a SIBLING of PUBLIC_DIR, never nested under it: a database dump contains every client's
// employee data and (bcrypt-hashed, still sensitive) password hashes, and PUBLIC_DIR is exactly the tree
// main.ts serves statically — nesting backups there would make them web-reachable by filename. Never
// referenced by useStaticAssets anywhere. See database-backup.service.ts.
export const BACKUPS_DIR = join(__dirname, '..', '..', 'backups');

// Documents and videos attached to Studio courses. Like BACKUPS_DIR, a sibling of PUBLIC_DIR and never served statically: a charter or an
// internal procedure is not public. Read only through CourseFileService, which checks who may see which file.
export const COURSE_FILES_DIR = join(__dirname, '..', '..', 'storage', 'course-files');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The folder of one organisation's course files (or Humely's catalogue's, for null). Built only from a validated UUID: no input ever reaches the path. */
export function courseFilesDirOf(organizationId: string | null): string {
  if (organizationId !== null && !UUID_RE.test(organizationId)) throw new Error('Invalid organisation id.');
  return join(COURSE_FILES_DIR, organizationId ?? 'platform');
}
