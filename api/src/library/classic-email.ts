// The "classic" notification layout used by the standalone e-mail templates: brand wordmark on white, a thin divider,
// short text, one big centred button, a grey footer band. Nested tables + inline single-value styles only (what the
// platform sanitizer keeps), 600 px column, explicit backgrounds so clients invert it consistently in dark mode.

export interface ClassicEmailSpec {
  brand: { name: string; color: string };
  preheader: string;
  greeting?: string;
  paragraphs: string[];
  cta: { label: string; background?: string; color?: string };
  help?: { lead: string; linkLabel: string };
  signoff?: string;
  footer: string[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = 'font-family:Arial, Helvetica, sans-serif';
const pad = (t: number, r: number, b: number, l: number) => `padding-top:${t}px;padding-right:${r}px;padding-bottom:${b}px;padding-left:${l}px`;
const mar = (t: number, b: number) => `margin-top:${t}px;margin-bottom:${b}px;margin-left:0px;margin-right:0px`;

export function renderClassicEmail(spec: ClassicEmailSpec): string {
  const p = (text: string) => `<p style="${mar(0, 18)};font-size:15px;line-height:24px;color:#555555;${FONT}">${esc(text)}</p>`;
  const bg = spec.cta.background ?? spec.brand.color;
  const fg = spec.cta.color ?? '#ffffff';
  return [
    `<div style="display:none;font-size:1px;color:#ededed;line-height:1px;max-width:0px">${esc(spec.preheader)}</div>`,
    `<table cellpadding="0" cellspacing="0" style="width:100%;background-color:#ededed"><tr><td align="center">`,
    `<table cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#ffffff">`,
    `<tr><td style="${pad(30, 30, 26, 30)}"><span style="font-size:32px;line-height:38px;font-weight:bold;color:${spec.brand.color};${FONT}">${esc(spec.brand.name)}</span></td></tr>`,
    `<tr><td style="height:2px;background-color:#d4d4d4;font-size:1px;line-height:1px">&nbsp;</td></tr>`,
    `<tr><td style="${pad(40, 30, 22, 30)}">`,
    p(spec.greeting ?? 'Bonjour {{first_name}},'),
    ...spec.paragraphs.map(p),
    `<div style="text-align:center;${mar(26, 30)}"><a href="{{link}}" style="display:inline-block;background-color:${bg};color:${fg};${pad(14, 34, 14, 34)};border-radius:2px;text-decoration:none;font-size:18px;${FONT}">${esc(spec.cta.label)}</a></div>`,
    spec.help ? `<p style="${mar(0, 18)};font-size:15px;line-height:24px;color:#555555;${FONT}">${esc(spec.help.lead)} <a href="{{link}}" style="color:${spec.brand.color};font-weight:bold;text-decoration:underline">${esc(spec.help.linkLabel)}</a>.</p>` : '',
    spec.signoff ? p(spec.signoff) : '',
    `</td></tr>`,
    `<tr><td style="${pad(32, 30, 30, 30)};background-color:#c8c8c8;text-align:center">${spec.footer.map((line) => `<p style="${mar(0, 6)};font-size:12px;line-height:18px;color:#555555;${FONT}">${esc(line)}</p>`).join('')}</td></tr>`,
    `</table></td></tr></table>`,
  ].join('');
}
