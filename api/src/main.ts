import 'dotenv/config';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { BadRequestException, Logger, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { flattenValidationErrors } from './common/validation-errors';
import { COURSE_IMAGES_DIR, UPLOADS_DIR } from './common/storage-paths';
import { corsOrigins } from './common/cors-origins';
import { trustProxyHops } from './common/throttler-tracker';

async function bootstrap() {
  // rawBody: true makes the exact bytes of every request body available as req.rawBody, alongside the
  // normal parsed req.body — needed by stripe-webhook.controller.ts, whose signature verification must hash
  // precisely what Stripe sent, not a re-serialized JSON.stringify of the parsed object. Every other route
  // is unaffected: this only adds a buffer, it never changes how req.body itself is parsed.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Behind a reverse proxy, req.ip (rate limits, logs) is the visitor only if the number of proxies is declared.
  const proxyHops = trustProxyHops(process.env.TRUST_PROXY);
  if (proxyHops !== null) app.set('trust proxy', proxyHops);

  // Default JSON limit is 100 kB: leave room for the (already size-validated) organisation logo sent as a data URL.
  app.useBodyParser('json', { limit: '200kb' });
  // crossOriginResourcePolicy: helmet's 'same-origin' default would let the browser block the web app (a different
  // origin/port) from loading this API's own static assets (Course Studio images, add-in icons, imported template
  // assets) via <img src>/<script src> — this API is deliberately consumed by a separate-origin frontend, so its
  // public, unguessable-URL static assets are meant to be cross-origin loadable. Real API responses are unaffected:
  // CORP only gates no-cors sub-resource loads, not fetch()/XHR, which are already governed by enableCors below.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  if (process.env.NODE_ENV === 'production' && corsOrigins() === true) new Logger('Bootstrap').warn('CORS_ORIGINS is not set: the API answers any origin. List the SaaS and admin console origins.');
  app.enableCors({
    // CORS_ORIGINS in production (the SaaS and admin console origins); unset, any origin as before (common/cors-origins.ts).
    origin: corsOrigins(),
    credentials: true,
    // What a file download tells the page (the saved name, and how many clients a consolidated report holds / left out): a cross-origin fetch cannot read
    // a response header that is not listed here.
    exposedHeaders: ['Content-Disposition', 'X-Report-Clients', 'X-Report-Excluded'],
  });
  // Static Outlook add-in icons only — the manifest/commands pages are served dynamically
  // (AddinAssetsController) since they need APP_URL/API_URL interpolated per deployment.
  app.useStaticAssets(join(__dirname, '..', 'public', 'addins', 'outlook', 'icons'), {
    prefix: '/addins/outlook/icons',
  });
  // Images re-hosted from imported template sources (see library/imported/) so a served simulation
  // never makes a real employee's browser fetch anything from a third-party host.
  app.useStaticAssets(join(__dirname, '..', 'public', 'imported-templates', 'assets'), {
    prefix: '/imported-templates/assets',
  });
  // Images uploaded from the Course Studio (slide images, course cover) — written at runtime by
  // TrainingService, see common/storage-paths.ts for the single shared path definition.
  mkdirSync(COURSE_IMAGES_DIR, { recursive: true });
  app.useStaticAssets(UPLOADS_DIR, { prefix: '/uploads' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      // Same 400 as before, plus `fields` ({ property: first message }) so forms can show each error under its field.
      exceptionFactory: (errors) => {
        const { messages, fields } = flattenValidationErrors(errors);
        return new BadRequestException({ message: messages, fields });
      },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.listen(process.env.PORT ?? 3001, '0.0.0.0');
}

bootstrap();
