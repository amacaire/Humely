import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The web app runs a verbatim copy of the commercial catalogue and engine (see api/scripts/sync-commercial.mjs). This fails the moment the two drift,
// which is what keeps "the price shown" and "the price charged" the same number.
const API_DIR = join(__dirname);
const WEB_DIR = join(__dirname, '..', '..', '..', 'web', 'src', 'lib', 'commercial');
const FILES = ['catalog.ts', 'pricing-engine.ts', 'entitlements.ts', 'seats.ts'];
const header = (name: string) => `/* eslint-disable */\n// GENERATED FILE — DO NOT EDIT. Copy of api/src/commercial/${name}, written by api/scripts/sync-commercial.mjs.\n// Change the API file, then run \`npm --prefix api run commercial:sync\`. A Jest test fails when this copy is stale.\n`;

describe('commercial/web-sync — the web copy of the catalogue and engine is current', () => {
  for (const name of FILES) {
    it(`${name} is identical in the web app`, () => {
      const webPath = join(WEB_DIR, name);
      expect(existsSync(webPath)).toBe(true);
      expect(readFileSync(webPath, 'utf8')).toBe(header(name) + readFileSync(join(API_DIR, name), 'utf8'));
    });
  }
});
