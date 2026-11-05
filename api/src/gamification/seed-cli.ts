import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { GamificationSeedService } from './gamification-seed.service';

/** `npm run db:seed:gamification` — (re)seeds badges and challenges. Idempotent. */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const r = await app.get(GamificationSeedService).seed();
  console.log(`Badges: ${r.badges} · Défis: ${r.challenges}`);
  await app.close();
}

void main();
