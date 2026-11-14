import { and, count, eq, inArray, isNull, ne } from 'drizzle-orm';
import { db, pgClient } from '../db';
import { trainingAssignments, trainingAttempts, trainingModules, trainingVersions } from '../db/schema';
import { convertLegacyCourse } from './legacy-course-conversion';

/**
 * One-off, idempotent: gives the Humely catalogue courses written in the first format (training_modules.content = { steps }, .quiz = { questions })
 * a Course Studio version, so they can be previewed, assigned, copied as models and edited like any other course.
 *   - the original `content` and `quiz` columns are NEVER touched (assignments made before keep playing exactly as they did);
 *   - the course keeps its id, slug, status and dates; a published course gets version 1 PUBLISHED plus a version 2 DRAFT copy, as a publication does;
 *   - a course that cannot be converted losslessly is reported and left alone;
 *   - --rollback undoes it for the given courses, only if nothing has used or edited the new versions yet.
 * Dry run by default. Not a migration: it converts content, it does not change the schema. It talks to the database only (no application context, so no
 * scheduler or queue worker starts alongside).
 *   npx ts-node -r dotenv/config -r tsconfig-paths/register src/training/migrate-legacy-courses-cli.ts [--id=<uuid>] [--apply | --rollback]
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function main() {
  const apply = process.argv.includes('--apply');
  const rollback = process.argv.includes('--rollback');
  const id = process.argv.find((arg) => arg.startsWith('--id='))?.split('=')[1];
  if (id && !UUID.test(id)) throw new Error('--id must be a UUID');
  if (rollback && !id) throw new Error('--rollback needs --id=<uuid> (one course at a time)');
  if (apply && rollback) throw new Error('--apply and --rollback are exclusive');

  let failures = 0;
  try {

    if (rollback) {
      await db.transaction(async (tx) => {
        const [course] = await tx.select().from(trainingModules).where(eq(trainingModules.id, id!)).for('update');
        if (!course) throw new Error('Unknown course.');
        const versions = await tx.select().from(trainingVersions).where(eq(trainingVersions.trainingId, course.id));
        const fromMigration = versions.length > 0 && versions.every((v) => JSON.stringify(v.content).includes('"legacy-section"'));
        if (!fromMigration) throw new Error('This course has versions that do not come from the conversion (or none): refusing to remove them.');
        if (versions.some((v) => v.revision > 0)) throw new Error('The draft was edited since the conversion: refusing to remove it.');
        const versionIds = versions.map((v) => v.id);
        const [{ assigned }] = await tx.select({ assigned: count() }).from(trainingAssignments).where(inArray(trainingAssignments.versionId, versionIds));
        const [{ attempted }] = await tx.select({ attempted: count() }).from(trainingAttempts).where(inArray(trainingAttempts.versionId, versionIds));
        if (assigned + attempted > 0) throw new Error('Assignments or attempts already use the converted versions: refusing to remove them.');
        console.log(`Rollback "${course.title}": ${versions.length} version(s).`);
        if (!apply) { console.log('Dry run: nothing changed. Re-run with --rollback --apply.'); return; }
        await tx.update(trainingModules).set({ publishedVersionId: null, draftVersionId: null }).where(eq(trainingModules.id, course.id));
        await tx.delete(trainingVersions).where(inArray(trainingVersions.id, versionIds));
        console.log('Rolled back.');
      });
      return;
    }

    const candidates = await db
      .select()
      .from(trainingModules)
      .where(and(eq(trainingModules.scope, 'PLATFORM'), isNull(trainingModules.publishedVersionId), isNull(trainingModules.draftVersionId), ne(trainingModules.status, 'ARCHIVED'), id ? eq(trainingModules.id, id) : undefined));
    console.log(`${candidates.length} catalogue course(s) without a Studio version.`);

    for (const course of candidates) {
      const { document, problems } = convertLegacyCourse(course.content, course.quiz);
      const items = document.sections[0]?.items ?? [];
      const questions = items.filter((item) => item.type === 'QUESTION').length;
      const [{ legacyAssignments }] = await db.select({ legacyAssignments: count() }).from(trainingAssignments).where(eq(trainingAssignments.trainingId, course.id));
      console.log(`- "${course.title}" (${course.id}, ${course.status}): ${items.length - questions} point(s) clé(s) + ${questions} question(s); ${legacyAssignments} existing assignment(s) keep playing the old format.`);
      if (problems.length > 0) { failures += 1; for (const problem of problems) console.log(`    NOT CONVERTED — ${problem}`); continue; }
      if (!apply) continue;

      await db.transaction(async (tx) => {
        const [locked] = await tx.select().from(trainingModules).where(eq(trainingModules.id, course.id)).for('update');
        if (!locked || locked.publishedVersionId || locked.draftVersionId) { console.log('    already converted by someone else, skipped.'); return; }
        const now = new Date();
        const published = locked.status === 'PUBLISHED';
        const [first] = await tx.insert(trainingVersions).values({ trainingId: course.id, organizationId: null, versionNumber: 1, state: published ? 'PUBLISHED' : 'DRAFT', content: document, createdBy: locked.createdBy, publishedAt: published ? (locked.publishedAt ?? now) : null }).returning();
        const [draft] = published ? await tx.insert(trainingVersions).values({ trainingId: course.id, organizationId: null, versionNumber: 2, state: 'DRAFT', content: document, createdBy: locked.createdBy }).returning() : [first];
        await tx.update(trainingModules).set({ publishedVersionId: published ? first.id : null, draftVersionId: draft.id }).where(eq(trainingModules.id, course.id));
        console.log(`    converted: version ${published ? '1 (published) + 2 (draft)' : '1 (draft)'}.`);
      });
    }
    if (!apply) console.log('Dry run: nothing changed. Re-run with --apply.');
  } finally {
    await pgClient.end({ timeout: 5 });
  }
  if (failures > 0) { console.error(`${failures} course(s) could not be converted.`); process.exitCode = 1; }
}

void main();
