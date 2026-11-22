import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN, EN_PARTS } from './messages/en';
import { placeholdersOf } from './translate';

/**
 * Every French text handed to `t('…')`, `tr('…')` or `tx('…')` must have its English text, with the same `{placeholders}`; every English text must
 * belong to a French text that exists in the source (a typo in a key would otherwise be a silent, forever-French string).
 */
const SRC = join(__dirname, '..', '..');
const CALL = /(?<![\w.$])(?:t|tr|tx)\(\s*('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\$])*`)/g;
const INTERPOLATED = /(?<![\w.$])(?:t|tr|tx)\(\s*`[^`]*\$\{/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' || path === join(SRC, 'lib', 'i18n') ? [] : files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function unquote(literal: string): string {
  return literal.slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c: string) => (c[0] === 'u' && c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : c === 'n' ? '\n' : c));
}

const used = new Map<string, string>();
const interpolated: string[] = [];
for (const file of files(SRC)) {
  const source = readFileSync(file, 'utf8');
  if (INTERPOLATED.test(source)) interpolated.push(relative(SRC, file));
  for (const match of source.matchAll(CALL)) used.set(unquote(match[1]), relative(SRC, file));
}

const placeholders = (text: string) => placeholdersOf(text).sort().join(',');

describe('i18n coverage', () => {
  it('has no translated text built with a template literal interpolation', () => {
    expect(interpolated).toEqual([]);
  });

  it('has an English text for every French text passed to t / tr / tx', () => {
    const missing = [...used].filter(([key]) => EN[key] === undefined).map(([key, file]) => `${file}: ${key}`);
    expect(missing).toEqual([]);
  });

  it('has no English text whose French source is not in the code', () => {
    // `common` is shared vocabulary that may be ahead of the code: only the area files must match the source exactly.
    const stale = Object.entries(EN_PARTS).filter(([part]) => part !== 'common').flatMap(([, messages]) => Object.keys(messages)).filter((key) => !used.has(key));
    expect(stale).toEqual([]);
  });

  it('defines no French text twice, even in two areas', () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const [part, messages] of Object.entries(EN_PARTS)) {
      for (const key of Object.keys(messages)) {
        if (seen.has(key)) twice.push(`${key} (${seen.get(key)} and ${part})`);
        seen.set(key, part);
      }
    }
    expect(twice).toEqual([]);
  });

  it('keeps the same placeholders in French and English, and no empty English text', () => {
    const wrong = Object.entries(EN).filter(([fr, en]) => en.trim() === '' || placeholders(fr) !== placeholders(en)).map(([fr]) => fr);
    expect(wrong).toEqual([]);
  });
});
