import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, eq, isNull } from 'drizzle-orm';
import { courseFilesDirOf } from '../common/storage-paths';
import { DatabaseService } from '../db/database.service';
import { trainingAssets } from '../db/schema';
import { decodeUploadedName, displayFileName, isFileKind, validateCourseFile } from './course-file';
import { TrainingService } from './training.service';

export type CourseFileHandle = { path: string; mime: string; name: string; sizeBytes: number };

const GRANT_TTL_SECONDS = 15 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Documents and videos of Studio courses, in private storage. Upload (an editor of the course), a short-lived grant so the studio can display
 * what it just uploaded, and — for a learner, see CourseLearningService.fileFor — the lookup that turns a file id into bytes on disk.
 * Nothing here serves a file to anyone: callers resolve a handle, the controller streams it.
 */
@Injectable()
export class CourseFileService {
  constructor(
    private readonly database: DatabaseService,
    private readonly trainings: TrainingService,
    private readonly jwt: JwtService,
  ) {}

  /** Stores one uploaded file. The bytes decide the format (course-file.ts); the client's mimetype and filename are never trusted, and the file
   * is stored under a random id, so the name cannot influence any path. */
  async upload(owner: string | null, trainingId: string, kindRaw: unknown, bytes: Buffer, originalName: unknown) {
    if (!isFileKind(kindRaw)) throw new BadRequestException('Type de fichier inconnu.');
    const training = await this.trainings.requireEditable(owner, trainingId);
    const validated = validateCourseFile(kindRaw, bytes);
    if (!validated.ok) throw new BadRequestException(validated.error);

    const id = randomUUID();
    const dir = courseFilesDirOf(owner);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, id), bytes);
    const name = displayFileName(decodeUploadedName(originalName), `${kindRaw}.${validated.ext}`);
    try {
      await this.database.client.insert(trainingAssets).values({ id, organizationId: owner, trainingId: training.id, kind: kindRaw, originalName: name, mime: validated.mime, sizeBytes: bytes.length });
    } catch (cause) {
      await rm(join(dir, id), { force: true }); // never leave bytes without a row
      throw cause;
    }
    return { assetId: id, name, mime: validated.mime, size: bytes.length, kind: kindRaw };
  }

  /** A link a viewer's browser can load (an `<video>`/`<a>` cannot send the session header), valid a few minutes, for one file of their own
   * organisation. Signed with the session key and marked as a file grant: it opens this one file and works as nothing else. */
  async grant(owner: string | null, trainingId: string, assetId: string) {
    // Viewing needs less than editing: a published Humely course's files are shown in an organisation's preview of it too.
    const training = await this.trainings.requireVisible(owner, trainingId);
    const asset = await this.find(training.ownerId, assetId);
    if (!asset) throw new NotFoundException('Fichier introuvable.');
    // An organisation previewing a Humely course sees the files its PUBLISHED version uses — never another file of the catalogue (one of a course
    // Humely has not published yet), which the id of a published course would otherwise open.
    if (owner !== null && training.ownerId === null && !(await this.trainings.publishedUses(owner, trainingId, asset.id))) throw new NotFoundException('Fichier introuvable.');
    const grant = await this.jwt.signAsync({ fileGrant: true, assetId: asset.id, orgId: training.ownerId }, { expiresIn: GRANT_TTL_SECONDS });
    return { path: `/api/v1/public/course-files/${grant}`, expiresInSeconds: GRANT_TTL_SECONDS };
  }

  async openByGrant(grant: string): Promise<CourseFileHandle> {
    let payload: { fileGrant?: boolean; assetId?: string; orgId?: string | null };
    try { payload = await this.jwt.verifyAsync(grant); } catch { throw new NotFoundException('Ce lien n’est plus valide.'); }
    if (payload.fileGrant !== true || typeof payload.assetId !== 'string') throw new NotFoundException('Ce lien n’est plus valide.');
    const asset = await this.find(payload.orgId ?? null, payload.assetId);
    if (!asset) throw new NotFoundException('Fichier introuvable.');
    return this.handle(asset);
  }

  /** The file for a learner: it must belong to their organisation (or Humely's catalogue). Whether their course version uses it is checked by the caller. */
  async openForOrganization(organizationId: string, assetId: string): Promise<CourseFileHandle> {
    if (!UUID.test(assetId)) throw new NotFoundException('Fichier introuvable.');
    const [row] = await this.database.client.select().from(trainingAssets).where(eq(trainingAssets.id, assetId));
    if (!row || (row.organizationId !== null && row.organizationId !== organizationId)) throw new NotFoundException('Fichier introuvable.');
    return this.handle(row);
  }

  private async find(owner: string | null, assetId: string) {
    if (!UUID.test(assetId)) return undefined;
    const [row] = await this.database.client.select().from(trainingAssets).where(and(eq(trainingAssets.id, assetId), owner === null ? isNull(trainingAssets.organizationId) : eq(trainingAssets.organizationId, owner)));
    return row;
  }

  private async handle(asset: typeof trainingAssets.$inferSelect): Promise<CourseFileHandle> {
    const path = join(courseFilesDirOf(asset.organizationId), asset.id);
    try { await stat(path); } catch { throw new NotFoundException('Fichier introuvable.'); }
    return { path, mime: asset.mime, name: asset.originalName, sizeBytes: asset.sizeBytes };
  }

  /** Removes every file of an organisation from disk (its erasure). The rows go with the organisation itself. */
  async eraseOrganizationFiles(organizationId: string): Promise<void> {
    await rm(courseFilesDirOf(organizationId), { recursive: true, force: true });
  }

  /** Files on disk that no row describes (an interrupted upload) — for the purge CLI. */
  async listDiskIds(owner: string | null): Promise<string[]> {
    try { return (await readdir(courseFilesDirOf(owner))).filter((name) => UUID.test(name)); } catch { return []; }
  }
}
