import type { EmailSpec } from './types';

// E-mail-safe layout: nested tables, inline styles only, 600 px max, real text/colour contrast, explicit backgrounds
// (mail clients invert those consistently in dark mode), preheader, plain-text alternative. Only CSS properties accepted
// by the platform sanitizer are used, so the stored HTML is exactly what is sent.

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = "font-family:Segoe UI, Helvetica, Arial, sans-serif";
// The platform sanitizer only keeps single-value lengths, so spacing is always written per side.
const pad = (t: number, r: number, b: number, l: number) => `padding-top:${t}px;padding-right:${r}px;padding-bottom:${b}px;padding-left:${l}px`;
const mar = (t: number, b: number) => `margin-top:${t}px;margin-bottom:${b}px;margin-left:0px;margin-right:0px`;

/** Paragraph strings may contain <strong> only; everything else is escaped. */
const rich = (s: string) => esc(s).replace(/&lt;(\/?)strong&gt;/g, '<$1strong>');

export function renderEmailHtml(spec: EmailSpec): string {
  const { brand } = spec;
  const p = (text: string) => `<p style="${mar(0, 16)};font-size:15px;line-height:24px;color:#1f2937;${FONT}">${rich(text)}</p>`;
  const small = (text: string) => `<p style="${mar(0, 12)};font-size:13px;line-height:20px;color:#6b7280;${FONT}">${rich(text)}</p>`;
  const facts = spec.facts?.length
    ? `<table cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;${mar(4, 20)};background-color:#f8fafc;border:1px solid #e5e7eb;border-radius:6px">${spec.facts
        .map(([k, v]) => `<tr><td style="${pad(9, 14, 9, 14)};font-size:13px;color:#6b7280;width:38%;${FONT}">${esc(k)}</td><td style="${pad(9, 14, 9, 14)};font-size:13px;color:#111827;font-weight:bold;${FONT}">${esc(v)}</td></tr>`)
        .join('')}</table>`
    : '';
  const cta = spec.cta
    ? `<table cellpadding="0" cellspacing="0" style="${mar(8, 24)}"><tr><td style="background-color:${brand.color};border-radius:6px"><a href="{{link}}" style="display:inline-block;background-color:${brand.color};color:#ffffff;${pad(13, 26, 13, 26)};border-radius:6px;text-decoration:none;font-weight:bold;font-size:15px;${FONT}">${esc(spec.cta.label)}</a></td></tr></table>`
    : '';
  return [
    `<div style="display:none;font-size:1px;color:#f3f4f6;line-height:1px;max-width:0px">${esc(spec.preheader)}</div>`,
    `<table cellpadding="0" cellspacing="0" style="width:100%;background-color:#f3f4f6"><tr><td align="center" style="${pad(28, 12, 28, 12)}">`,
    `<table cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:8px;border-collapse:separate">`,
    `<tr><td style="${pad(22, 32, 18, 32)};border:0"><span style="display:inline-block;width:14px;height:14px;background-color:${brand.color};border-radius:3px"></span><span style="font-size:17px;font-weight:bold;color:#111827;padding-left:9px;${FONT}">${esc(brand.name)}</span></td></tr>`,
    `<tr><td style="${pad(6, 32, 8, 32)}">`,
    spec.heading ? `<h1 style="${mar(0, 16)};font-size:21px;line-height:28px;color:#111827;font-weight:bold;${FONT}">${esc(spec.heading)}</h1>` : '',
    p(spec.greeting ?? 'Bonjour {{first_name}},'),
    ...spec.paragraphs.map(p),
    facts,
    cta,
    ...(spec.after ?? []).map(small),
    spec.signature?.length ? `<p style="${mar(8, 22)};font-size:14px;line-height:22px;color:#374151;${FONT}">${spec.signature.map(esc).join('<br />')}</p>` : '',
    `</td></tr>`,
    `<tr><td style="${pad(18, 32, 18, 32)};background-color:#f9fafb">${spec.footer.map((line) => `<p style="${mar(0, 6)};font-size:12px;line-height:18px;color:#6b7280;${FONT}">${esc(line)}</p>`).join('')}</td></tr>`,
    `</table></td></tr></table>`,
  ].join('');
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '');

/** Plain-text alternative built from the same spec (so both parts always say the same thing). */
export function renderEmailText(spec: EmailSpec): string {
  const lines: string[] = [spec.greeting ?? 'Bonjour {{first_name}},', ''];
  if (spec.heading) lines.unshift(spec.heading, '');
  for (const paragraph of spec.paragraphs) lines.push(stripTags(paragraph), '');
  for (const [k, v] of spec.facts ?? []) lines.push(`${k} : ${v}`);
  if (spec.facts?.length) lines.push('');
  if (spec.cta) lines.push(`${spec.cta.label} : {{link}}`, '');
  for (const a of spec.after ?? []) lines.push(stripTags(a), '');
  if (spec.signature?.length) lines.push(...spec.signature, '');
  lines.push('--', ...spec.footer);
  return lines.join('\n');
}
