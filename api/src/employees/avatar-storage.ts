import { unlink } from 'fs/promises';
import { join } from 'path';
import { UPLOADS_DIR } from '../common/storage-paths';

/** Deletes a stored employee photo. Only ever a file under the avatar folder — a stored URL is never trusted as a path. */
export async function removeStoredAvatar(url: string | null) {
  if (!url || !url.startsWith('/uploads/avatars/')) return;
  const relative = url.replace('/uploads/', '');
  if (relative.includes('..')) return;
  await unlink(join(UPLOADS_DIR, relative)).catch(() => undefined);
}
