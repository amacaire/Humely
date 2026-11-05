// Pure, dependency-free (no @nestjs/common import — see CreateTemplateDraftTool's own comment on why
// that matters for Jest in this project) mapping from the model's loose, content-only tool input to a
// real TemplateBlockDocument. Kept separate from create-template-draft.tool.ts so this logic — the
// part most worth testing — can actually be unit-tested.

import type { LeafBlock, TemplateBlock, TemplateBlockDocument } from '../../common/template-compiler/block-schema';

export type RawBlock = { type?: unknown; text?: unknown; level?: unknown; href?: unknown; variant?: unknown; usernameLabel?: unknown; passwordLabel?: unknown; label?: unknown; digits?: unknown; providers?: unknown };
export type RawTemplate = { kind?: unknown; name?: unknown; subject?: unknown; category?: unknown; primaryColor?: unknown; blocks?: unknown };

const asString = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v : fallback);
// checkUrl (block-schema.ts) only ever accepts https://, a {{variable}} placeholder, or "#" — never a bare/relative
// path. A model-supplied href outside that is swapped for {{link}}, the simulation's own dynamic destination,
// rather than letting the whole draft fail validation over one bad field.
const SAFE_HREF = /^(#|https:\/\/|\{\{[a-zA-Z_]+\}\})/;
const safeHref = (v: unknown): string => (typeof v === 'string' && SAFE_HREF.test(v) ? v : '{{link}}');
const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;

/**
 * Turns the model's loose, content-only tool input into a real TemplateBlockDocument. Every purely
 * visual property (color, size, alignment, padding…) is this module's own fixed, on-brand default,
 * never something the model is asked to pick — keeps the tool schema small enough for a weaker model
 * to fill in reliably, and the output always looks deliberately designed rather than guessed at. The
 * result still funnels through `validateBlockDocument` (the same validator the real create endpoint
 * uses) before anything is written. IMAGE, SOCIAL, DOCUMENT and COLUMNS are out of scope for drafting —
 * an image needs a real asset the model can't produce, and the others are refinements an author adds
 * by hand afterward in the visual editor.
 */
export function buildBlockDocument(input: RawTemplate): TemplateBlockDocument {
  let counter = 0;
  const nextId = () => `block_${++counter}`;
  const container = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };

  const rawBlocks = Array.isArray(input.blocks) ? (input.blocks as RawBlock[]) : [];
  const blocks: TemplateBlock[] = rawBlocks.map((raw): LeafBlock => {
    const id = nextId();
    switch (raw.type) {
      case 'HEADING':
        return { id, type: 'HEADING', container, props: { text: asString(raw.text, 'Titre'), level: [1, 2, 3].includes(raw.level as number) ? (raw.level as 1 | 2 | 3) : 1, align: 'left', color: '#111827', fontSize: 24, bold: true, italic: false, underline: false } };
      case 'BUTTON':
        return { id, type: 'BUTTON', container, props: { text: asString(raw.text, 'En savoir plus'), href: safeHref(raw.href), align: 'center', backgroundColor: '#7c3aed', textColor: '#ffffff', borderRadius: 10, fullWidth: false, bold: true, paddingY: 14, paddingX: 28 } };
      case 'DIVIDER':
        return { id, type: 'DIVIDER', container, props: { color: '#e5e7eb', thickness: 1 } };
      case 'SPACER':
        return { id, type: 'SPACER', container, props: { height: 24 } };
      case 'CREDENTIALS':
        return { id, type: 'CREDENTIALS', container, props: { usernameLabel: asString(raw.usernameLabel, 'Adresse e-mail'), usernamePlaceholder: 'nom@entreprise.com', passwordLabel: asString(raw.passwordLabel, 'Mot de passe'), passwordPlaceholder: '••••••••', borderRadius: 8 } };
      case 'OTP':
        return { id, type: 'OTP', container, props: { label: asString(raw.label, 'Code de vérification'), digits: ([4, 5, 6, 7, 8].includes(raw.digits as number) ? raw.digits : 6) as 4 | 5 | 6 | 7 | 8, borderRadius: 8 } };
      case 'ALERT':
        return { id, type: 'ALERT', container, props: { text: asString(raw.text, 'Action requise'), variant: raw.variant === 'danger' || raw.variant === 'info' || raw.variant === 'success' ? raw.variant : 'warning' } };
      case 'SSO': {
        const providers = Array.isArray(raw.providers) ? raw.providers.filter((p): p is 'google' | 'apple' | 'microsoft' => p === 'google' || p === 'apple' || p === 'microsoft') : [];
        return { id, type: 'SSO', container, props: { providers: providers.length > 0 ? providers : ['google'], href: safeHref(raw.href), borderRadius: 8 } };
      }
      case 'TEXT':
      default:
        return { id, type: 'TEXT', container, props: { text: asString(raw.text, ''), align: 'left', color: '#374151', fontSize: 15, bold: false, italic: false, underline: false } };
    }
  });

  const primaryColor = typeof input.primaryColor === 'string' && SAFE_COLOR.test(input.primaryColor) ? input.primaryColor : '#2563eb';
  return { version: 1, blocks, designTokens: { primaryColor, backgroundColor: '#f3f4f6', backgroundImage: null, cardBackgroundColor: null, verticalAlign: 'top', fontFamily: "Helvetica, Arial, sans-serif", contentWidth: 600 } };
}
