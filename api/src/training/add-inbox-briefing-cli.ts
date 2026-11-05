import { eq } from 'drizzle-orm';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import { TrainingService } from './training.service';
import type { CourseDocument, SlideItem } from './course-content';

/**
 * Inserts a briefing SLIDE right before the inbox-investigation screen: the context and the consignes that used to
 * sit as a label/title/instruction above the mailbox itself (now removed from InboxInvestigationView, which shows
 * nothing but the inbox — see that component's own comment). Run once via:
 *   npx ts-node -r tsconfig-paths/register src/training/add-inbox-briefing-cli.ts
 */

const TRAINING_ID = 'adf9b08b-3995-493a-9acf-2f330b18399a';

const briefingSlide: SlideItem = {
  id: 'inbox-briefing',
  type: 'SLIDE',
  title: 'Votre mission : retrouvez l’email piégé parmi 5',
  content:
    '<p><b>Mettez-vous à la place de la personne qui vient d’ouvrir sa messagerie professionnelle.</b> Cinq emails attendent dans la boîte de réception.</p>' +
    '<h3>Le contexte</h3>' +
    '<p>Un seul de ces cinq messages est une tentative de fraude au président. Les quatre autres sont des échanges professionnels tout à fait normaux — RH, un collègue, une notification automatique, un rappel administratif.</p>' +
    '<h3>Votre mission</h3>' +
    '<ul>' +
    '<li>Ouvrez les cinq emails, dans l’ordre de votre choix.</li>' +
    '<li>Examinez l’expéditeur, le corps du message, les pièces jointes et les liens.</li>' +
    '<li>Une fois les cinq consultés, signalez celui qui vous semble frauduleux.</li>' +
    '</ul>' +
    '<p>Aucun indice ne sera mis en évidence pour vous : c’est exactement comme dans une vraie boîte mail. <b>À vous de jouer.</b></p>',
};

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const database = app.get(DatabaseService);
    const [admin] = await database.client.select().from(users).where(eq(users.isPlatformAdmin, true)).limit(1);
    if (!admin) throw new Error('No platform admin user found to attribute this revision to.');

    const trainings = app.get(TrainingService);
    const current = await trainings.getContent(null, TRAINING_ID);
    const existing = current.content as CourseDocument;

    const nextContent: CourseDocument = {
      ...existing,
      sections: existing.sections.map((section) => (section.id === 'sec-test' ? { ...section, items: [briefingSlide, ...section.items] } : section)),
    };

    await trainings.updateContent(null, TRAINING_ID, current.revision, nextContent);
    console.log('content revised');

    const published = await trainings.publish(null, admin.id, TRAINING_ID);
    console.log('republished', published);
  } finally {
    await app.close();
  }
}

void main();
