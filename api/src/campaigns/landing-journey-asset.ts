import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// api/assets/landing-journey.js: hand-written (unlike landing-strength.js, it is not generated), read once, served with a content-hash version.
const CANDIDATES = [resolve(__dirname, '..', '..', 'assets', 'landing-journey.js'), resolve(process.cwd(), 'assets', 'landing-journey.js')];
let cached: { available: boolean; body: Buffer; version: string } | null = null;

export function landingJourneyScript() {
  if (cached) return cached;
  const file = CANDIDATES.find((f) => existsSync(f));
  if (!file) return (cached = { available: false, body: Buffer.alloc(0), version: '' });
  const body = readFileSync(file);
  return (cached = { available: true, body, version: createHash('sha256').update(body).digest('hex').slice(0, 16) });
}
