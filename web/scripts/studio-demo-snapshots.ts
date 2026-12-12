// Generates the e-mails of the marketing page's studio demonstration (/produits/simulation, section « Créer »).
//
// The visitor of the public site has no account, so the page cannot ask the API for a render (POST /templates/preview is, and
// stays, authenticated). Instead, each e-mail of the demonstration is built HERE from the Creator Studio's own sections and block
// builders (web/src/lib/studio) and rendered ONCE by the exact pipeline of the product's preview and send — validateBlockDocument →
// renderBlocksToEmailHtml → compileEmailHtml (CSS inlining) → sanitizeTemplateHtmlAllowingStyle. What the page shows is therefore
// the real renderer's output, not a second implementation of it.
//
// The variables are left as they are ({{first_name}}, {{company_name}}, …): the page substitutes them with what the visitor types,
// HTML-escaped, exactly like the product substitutes them at send time. The brand colour is a placeholder (BRAND) the page swaps
// for the colour chosen. The output is a static TypeScript module, loaded only when the section comes near the screen.
//
// Run after changing a section, a builder or the renderer:  npx tsx web/scripts/studio-demo-snapshots.ts   (from the repository root)

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SECTIONS } from '../src/lib/studio/sections';
import { divider, document, heading, paragraph } from '../src/lib/studio/builders';
import { BLOCK_LABELS, type TemplateBlock, type TemplateBlockDocument } from '../src/lib/template-blocks';
import { validateBlockDocument } from '../../api/src/common/template-compiler/block-schema';
import { renderBlocksToEmailHtml } from '../../api/src/common/template-compiler/blocks-renderer';
import { compileEmailHtml } from '../../api/src/common/template-compiler/email-compiler';
import { sanitizeTemplateHtmlAllowingStyle } from '../../api/src/common/html-sanitizer';

/** A colour no section uses: every occurrence in the output is the brand colour, and only that. */
const BRAND = '#a1b2c3';

const section = (id: string) => {
  const found = SECTIONS.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown studio section: ${id}`);
  return found.build(BRAND);
};
/** The sender's name at the top, as a mail of that sender would carry it. */
const brandLine = (text: string) => heading(text, { size: 17, color: BRAND, letterSpacing: -0.2, container: { paddingTop: 0, paddingBottom: 4 } });
const rule = () => divider('#e2e8f0', { paddingTop: 6, paddingBottom: 14 });

type Situation = { id: string; label: string; hint: string; sectionId: string; sender: string; address: string; subject: string; blocks: TemplateBlock[] };

const SITUATIONS: Situation[] = [
  {
    id: 'facture', label: 'Facture fournisseur', hint: 'La comptabilité, cible n° 1 des fraudes au paiement.', sectionId: 'mail-invoice',
    sender: 'Fournisseur Pro · Facturation', address: 'facturation@fournisseur-pro.example', subject: 'Facture FA-2026-0412 en attente de validation',
    blocks: [brandLine('Fournisseur Pro'), rule(), ...section('mail-invoice'), paragraph('Facture adressée à **{{company_name}}**. Sans validation avant l’échéance, des pénalités de retard s’appliqueront.', { size: 14, color: '#475569', container: { paddingTop: 14 } })],
  },
  {
    id: 'document', label: 'Document partagé', hint: 'Le faux partage, piège le plus cliqué en entreprise.', sectionId: 'mail-shared-document',
    sender: 'Claire Martin (via Partage)', address: 'partage@documents-en-ligne.example', subject: '{{first_name}}, un document vous a été partagé',
    blocks: [brandLine('Partage de documents'), rule(), ...section('mail-shared-document'), paragraph('Cordialement,\n**Claire Martin**\nService Finance · {{company_name}}', { size: 14, color: '#475569', container: { paddingTop: 16 } })],
  },
  {
    id: 'alerte', label: 'Alerte de sécurité', hint: 'L’urgence qui fait agir avant de réfléchir.', sectionId: 'mail-security-alert',
    sender: 'Support informatique', address: 'securite@support-informatique.example', subject: 'Connexion inhabituelle détectée sur votre compte',
    blocks: [brandLine('Support informatique'), rule(), ...section('mail-security-alert'), paragraph('L’équipe informatique · {{company_name}}', { size: 13, color: '#64748b', container: { paddingTop: 16 } })],
  },
];

/** Stable ids (the builders' ids carry a timestamp): the output only changes when the content does. */
function withStableIds(situation: string, blocks: TemplateBlock[]): TemplateBlock[] {
  return blocks.map((b, i) => ({ ...b, id: `demo_${situation}_${i + 1}` }) as TemplateBlock);
}

const out: Record<string, unknown>[] = [];
for (const s of SITUATIONS) {
  const doc: TemplateBlockDocument = document(withStableIds(s.id, s.blocks), { primaryColor: BRAND, backgroundColor: '#f1f5f9', cardBackgroundColor: '#ffffff', cardRadius: 14, cardPadding: 32, contentWidth: 600 });
  // The product's own pipeline, in the product's own order (common/preview.controller.ts).
  const valid = validateBlockDocument(JSON.parse(JSON.stringify(doc)));
  const html = sanitizeTemplateHtmlAllowingStyle(compileEmailHtml(renderBlocksToEmailHtml(valid as never)));
  const blocks = valid.blocks.map((b) => ({ domId: `b-${b.id}`, type: b.type, label: BLOCK_LABELS[b.type as keyof typeof BLOCK_LABELS] }));
  for (const b of blocks) if (!html.includes(`id="${b.domId}"`)) throw new Error(`${s.id}: block ${b.domId} has no row in the render`);
  if (!html.includes(BRAND)) throw new Error(`${s.id}: the brand colour does not appear in the render`);
  // A divider is a line: the sanitiser used to drop its `border-top`, leaving an empty gap in every e-mail (fixed 2026-12-12).
  for (const b of blocks.filter((x) => x.type === 'DIVIDER')) {
    const row = html.slice(html.indexOf(`id="${b.domId}"`)).split('</tr>')[0];
    if (!/border-top:\s*\d/.test(row)) throw new Error(`${s.id}: the divider ${b.domId} lost its line in the render`);
  }
  out.push({ id: s.id, label: s.label, hint: s.hint, sender: s.sender, address: s.address, subject: s.subject, html, blocks });
}

const target = join(__dirname, '../src/components/marketing/simulation/studio-demo-renders.ts');
writeFileSync(target, `// GENERATED by web/scripts/studio-demo-snapshots.ts — do not edit by hand (run the script again).
// Real renders of the Creator Studio pipeline, with the template variables left in place and ${BRAND} as the brand colour.

export const DEMO_BRAND_PLACEHOLDER = '${BRAND}';

export type DemoBlock = { domId: string; type: string; label: string };
export type DemoRender = { id: string; label: string; hint: string; sender: string; address: string; subject: string; html: string; blocks: DemoBlock[] };

export const DEMO_RENDERS: DemoRender[] = ${JSON.stringify(out, null, 2)};
`);
console.log(`wrote ${target} (${out.length} e-mails, ${out.reduce((n, r) => n + String(r.html).length, 0)} characters of HTML)`);
