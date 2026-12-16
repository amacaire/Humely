import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SentinelWorkerModule } from './sentinel-worker.module';

/**
 * Entry point of the Sentinel worker process (PERF-02): `node dist/sentinel/sentinel-worker.main`. It processes agent uploads, Microsoft collections,
 * analyses and Sentinel's schedules, in its own memory, away from the process that serves every organisation. Needs the same environment as the API
 * (DATABASE_URL, REDIS_URL, keys), and the API with SENTINEL_WORKER=external.
 */
async function bootstrap() {
  process.env.SENTINEL_PROCESS_ROLE = 'worker';
  if (process.env.REDIS_ENABLED === 'false' || !process.env.REDIS_URL) throw new Error('The Sentinel worker needs Redis (REDIS_URL): jobs reach it through the queue.');
  // Set before the services are instantiated (just below): SentinelQueueService reads the role in its constructor.
  const app = await NestFactory.createApplicationContext(SentinelWorkerModule);
  app.enableShutdownHooks();
  new Logger('SentinelWorker').log('Sentinel worker started.');
}

bootstrap().catch((error: Error) => {
  new Logger('SentinelWorker').error(`Sentinel worker failed to start: ${error.message}`);
  process.exit(1);
});
