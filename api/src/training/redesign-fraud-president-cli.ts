import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { TrainingService } from './training.service';
import { validateForPublish } from './course-content';
import { FRAUD_PRESIDENT_DURATION_MINUTES as DURATION_MINUTES, FRAUD_PRESIDENT_TRAINING_ID as TRAINING_ID, fraudPresidentCourse as content } from './fraud-president-course';

/**
 * Publishes the redesigned "fraude au président et faux RIB" course (content and rationale: fraud-president-course.ts) through
 * the same path as the Course Studio: updateContent (validation + sanitization) on the draft, then publish (a new pinned
 * version — learners already in the course keep the version they started). Run once with:
 *   npx ts-node -r tsconfig-paths/register src/training/redesign-fraud-president-cli.ts
 */

async function main() {
  const issues = validateForPublish(content);
  if (issues.blocking.length > 0) throw new Error(`Content not publishable: ${issues.blocking.join(' | ')}`);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const database = app.get(DatabaseService);
    const [admin] = await database.client.select().from(users).where(eq(users.isPlatformAdmin, true)).limit(1);
    if (!admin) throw new Error('No platform admin user found to attribute this revision to.');

    const trainings = app.get(TrainingService);
    const current = await trainings.getContent(null, TRAINING_ID);
    await trainings.updateContent(null, TRAINING_ID, current.revision, content);
    await trainings.updateMetadata(null, TRAINING_ID, { durationMinutes: DURATION_MINUTES });
    console.log('content revised, warnings:', issues.warnings);

    const published = await trainings.publish(null, admin.id, TRAINING_ID);
    console.log('republished', published);
  } finally {
    await app.close();
  }
}

if (require.main === module) void main();
