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
