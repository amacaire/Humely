#!/usr/bin/env node
// Copies the commercial source of truth (catalogue, pricing engine, entitlement resolver, seat rules) from the API into the web app, verbatim.
// The API owns these files; the web copy exists so the public pricing page, the in-app calculator and Stripe Checkout run the SAME code on the SAME data
// (no second implementation to keep in sync by hand). `src/commercial/web-sync.spec.ts` fails if a copy is out of date: run `npm run commercial:sync`
// after any change to those files.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILES = ['catalog.ts', 'pricing-engine.ts', 'entitlements.ts', 'seats.ts'];
export const header = (name) => `/* eslint-disable */\n// GENERATED FILE — DO NOT EDIT. Copy of api/src/commercial/${name}, written by api/scripts/sync-commercial.mjs.\n// Change the API file, then run \`npm --prefix api run commercial:sync\`. A Jest test fails when this copy is stale.\n`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = join(root, 'web', 'src', 'lib', 'commercial');
  mkdirSync(out, { recursive: true });
  for (const name of FILES) {
    writeFileSync(join(out, name), header(name) + readFileSync(join(root, 'api', 'src', 'commercial', name), 'utf8'));
    console.log(`synced ${name}`);
  }
}
