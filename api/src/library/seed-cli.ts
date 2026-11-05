import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { LibrarySeedService } from './library-seed.service';

/** `npm run db:seed:library` — (re)seeds the template library. Idempotent; prints what changed. */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const result = await app.get(LibrarySeedService).seed();
  for (const r of result) console.log(`${r.outcome.padEnd(9)} ${r.slug}${r.version ? ` (v${r.version})` : ''}`);
  await app.close();
}

void main();
