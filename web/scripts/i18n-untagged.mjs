// Lists French texts still written in dur (not passed to t() / tr() / tx()) in the given files or folders: JSX text, and string literals that look
// like a sentence or a label shown to a person. Heuristic, meant to drive the translation work, not a gate:
//   node scripts/i18n-untagged.mjs src/app/(app)/campaigns src/components/campaigns
// Ignored: imports, class names, keys, ids, URLs, CSS, test files, comments, and strings already inside t / tr / tx / tx-like helpers.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const FRENCH = /[a-zà-ÿœ]{2,}/i;
const ACCENT = /[àâäçéèêëîïôöùûüÿœ’«»]/i;
const WORDS = /[A-Za-zÀ-ÿœ’']+\s+[A-Za-zÀ-ÿœ’']+/;
const SKIP_ATTR = new Set(['className', 'key', 'id', 'href', 'src', 'type', 'name', 'role', 'htmlFor', 'rel', 'target', 'method', 'autoComplete', 'inputMode', 'lang', 'data-testid', 'as', 'variant', 'size', 'tone', 'width', 'mode', 'kind', 'icon', 'value', 'defaultValue', 'accept', 'pattern', 'form', 'scope', 'dir', 'viewBox', 'd', 'fill', 'stroke', 'encType', 'sizes', 'loading', 'spellCheck']);
const TRANSLATORS = new Set(['t', 'tr', 'tx']);
const IGNORED_CALLS = new Set(['require', 'import', 'apiFetch', 'fetch', 'useQuery', 'console.log', 'console.warn', 'console.error', 'Error', 'new Error', 'replaceState', 'pushState', 'push', 'replace', 'startsWith', 'endsWith', 'includes', 'split', 'join', 'querySelector', 'getElementById', 'setAttribute', 'addEventListener', 'removeEventListener', 'localStorage.setItem', 'localStorage.getItem', 'sessionStorage.getItem', 'sessionStorage.setItem', 'invalidateQueries', 'trackMarketingEvent', 'URLSearchParams.get', 'params.get', 'searchParams.get', 'matchMedia']);

function walk(path) {
  if (statSync(path).isDirectory()) return readdirSync(path).flatMap((n) => (n === 'node_modules' || n === 'i18n' ? [] : walk(join(path, n))));
  return /\.tsx?$/.test(path) && !/\.(test|spec)\.tsx?$/.test(path) && !/\.d\.ts$/.test(path) ? [path] : [];
}

function calleeName(node) {
  const e = node.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return `${ts.isIdentifier(e.expression) ? e.expression.text : ''}.${e.name.text}`.replace(/^\./, '');
  return '';
}

function insideTranslator(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isCallExpression(p)) {
      const name = calleeName(p);
      const last = name.split('.').pop();
      if (TRANSLATORS.has(last)) return true;
      if (IGNORED_CALLS.has(name) || IGNORED_CALLS.has(last)) return true;
    }
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isTypeNode(p)) return true;
    // 'use client' and other directives.
    if (ts.isExpressionStatement(p) && p.expression === node) return true;
    if (ts.isJsxAttribute(p) && SKIP_ATTR.has(p.name.getText())) return true;
    if (ts.isPropertyAssignment(p) && ['className', 'queryKey', 'key', 'id', 'href', 'icon', 'tone', 'kind', 'color', 'value', 'method', 'path', 'code', 'type', 'variant', 'status', 'mode'].includes(p.name.getText())) return true;
    if (ts.isElementAccessExpression(p) || ts.isCaseClause(p)) return true;
    if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken].includes(p.operatorToken.kind)) return true;
  }
  return false;
}

const looksShown = (text, inJsx) => {
  const s = text.trim();
  if (s.length < 2 || !FRENCH.test(s)) return false;
  // A single capitalised word written in JSX ("Annuler", "Statut") is a label, not an identifier.
  if (inJsx && /^[A-ZÀ-Ý][a-zà-ÿ]{2,}[.…]?$/.test(s)) return true;
  if (/^[a-z0-9_.:/#@?&=-]+$/i.test(s) && !ACCENT.test(s)) return false; // identifiers, paths, keys
  if (/^(https?:|mailto:|\/|#|\.|[a-z-]+:[a-z])/i.test(s)) return false;
  if (/\b(px|rem|rgba?|var\(|grid|flex|hover:|dark:|sm:|md:|lg:|bg-|text-|border-)/.test(s)) return false;
  return ACCENT.test(s) || WORDS.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]{2,}/.test(s);
};

const targets = (process.argv.length > 2 ? process.argv.slice(2) : ['src']).map((p) => resolve(p));
let total = 0;
for (const file of targets.flatMap(walk)) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = [];
  const visit = (node) => {
    let text = null;
    if (ts.isJsxText(node)) text = node.getText();
    else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) text = node.text;
    else if (ts.isTemplateExpression(node)) text = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(' ');
    const inJsx = !!node.parent && (ts.isJsxText(node) || ts.isJsxAttribute(node.parent) || (ts.isJsxExpression(node.parent) && !ts.isCallExpression(node.parent.parent)) || ts.isConditionalExpression(node.parent));
    if (text !== null && looksShown(text, inJsx) && !insideTranslator(node)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart());
      found.push(`${line + 1}: ${text.trim().replace(/\s+/g, ' ').slice(0, 110)}`);
      if (ts.isTemplateExpression(node)) return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (found.length) {
    console.log(`\n${relative(process.cwd(), file)} (${found.length})`);
    for (const f of found) console.log(`  ${f}`);
    total += found.length;
  }
}
console.log(`\n${total} untagged text(s)`);
