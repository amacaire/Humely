// Lists the French texts passed to t() / tr() / tx() in the given files (default: all of src/) that have no English text yet.
// Usage: node scripts/i18n-missing.mjs [file-or-folder ...]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const SRC = resolve('src');
const MESSAGES = join(SRC, 'lib', 'i18n', 'messages', 'en');
const CALL = /(?<![\w.$])(?:t|tr|tx)\(\s*('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\$])*`)/g;
const unquote = (l) => l.slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c) => (c[0] === 'u' && c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : c === 'n' ? '\n' : c));

function walk(path) {
  if (statSync(path).isDirectory()) return readdirSync(path).flatMap((n) => (n === 'node_modules' ? [] : walk(join(path, n))));
  return /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) ? [path] : [];
}

// The message files are plain object literals: read them as text and evaluate the literal (no TypeScript loader needed).
const EN = {};
for (const name of readdirSync(MESSAGES).filter((n) => n.endsWith('.ts') && n !== 'index.ts')) {
  const text = readFileSync(join(MESSAGES, name), 'utf8');
  const body = text.slice(text.indexOf('{', text.indexOf('=')), text.lastIndexOf('}') + 1);
  Object.assign(EN, new Function(`return (${body});`)());
}

const targets = process.argv.length > 2 ? process.argv.slice(2).map((p) => resolve(p)) : [SRC];
let missing = 0;
for (const file of targets.flatMap(walk)) {
  const keys = new Set([...readFileSync(file, 'utf8').matchAll(CALL)].map((m) => unquote(m[1])));
  for (const key of keys) if (EN[key] === undefined) { console.log(`${relative(process.cwd(), file)}: ${JSON.stringify(key)}`); missing++; }
}
console.log(missing ? `\n${missing} text(s) without English` : 'All texts passed to t / tr / tx have an English text.');
