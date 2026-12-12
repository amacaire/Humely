import 'dotenv/config';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ArgumentMetadata, BadRequestException, Logger, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { json } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { dropUndefined } from './common/drop-undefined';
import { flattenValidationErrors } from './common/validation-errors';
import { COURSE_IMAGES_DIR, UPLOADS_DIR } from './common/storage-paths';
import { corsOrigins } from './common/cors-origins';
import { trustProxyHops } from './common/throttler-tracker';

/** The global ValidationPipe, plus: a field the client did not send is absent from the DTO, never present as `undefined` (see dropUndefined). */
class DtoValidationPipe extends ValidationPipe {
  async transform(value: unknown, metadata: ArgumentMetadata) {
    const result = await super.transform(value, metadata);
    // Only what the client sent: a custom parameter decorator (the signed-in user…) is left exactly as it is.
    return metadata.type === 'body' || metadata.type === 'query' ? dropUndefined(result) : result;
  }
}

async function bootstrap() {
  // rawBody: true makes the exact bytes of every request body available as req.rawBody, alongside the
  // normal parsed req.body — needed by stripe-webhook.controller.ts, whose signature verification must hash
  // precisely what Stripe sent, not a re-serialized JSON.stringify of the parsed object. Every other route
  // is unaffected: this only adds a buffer, it never changes how req.body itself is parsed.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  // Behind a reverse proxy, req.ip (rate limits, logs) is the visitor only if the number of proxies is declared.
  const proxyHops = trustProxyHops(process.env.TRUST_PROXY);
  if (proxyHops !== null) app.set('trust proxy', proxyHops);

  // A whole Course Studio course travels in one PATCH (autosave): it is the one JSON body that can legitimately be large (rich-text slides,
  // transcripts), so its route gets its own, bigger limit. Registered BEFORE the general parser below, which then skips an already-parsed body.
  // The content is still capped by what it may weigh once saved (MAX_COURSE_CONTENT_BYTES), checked by the service.
  app.use(/^\/api\/v1\/(admin\/)?trainings\/[^/]+\/content\/?$/, (req: Request, res: Response, next: NextFunction) => (req.method === 'PATCH' ? json({ limit: '2mb' })(req, res, next) : next()));
  // A CSV of 2 000 people travels as one JSON string (about 150-400 kB with long addresses and groups): the import and its preview get a bigger
  // limit than the 200 kB default, nothing else does. The row cap (2 000) is enforced by the service, whatever the weight.
  app.use(/^\/api\/v1\/employees\/import(\/preview)?\/?$/, (req: Request, res: Response, next: NextFunction) => (req.method === 'POST' ? json({ limit: '1mb' })(req, res, next) : next()));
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
  // Social-network logos of the page/e-mail blocks (PNG, re-hosted: see api/public/social-assets). Same rule as the SSO logos.
  app.useStaticAssets(join(__dirname, '..', 'public', 'social-assets'), {
    prefix: '/social-assets',
  });
  // Images uploaded from the Course Studio (slide images, course cover) — written at runtime by
  // TrainingService, see common/storage-paths.ts for the single shared path definition.
  mkdirSync(COURSE_IMAGES_DIR, { recursive: true });
  app.useStaticAssets(UPLOADS_DIR, { prefix: '/uploads' });
  app.useGlobalPipes(
    new DtoValidationPipe({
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
