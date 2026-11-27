// Writes every e-mail Humely sends, rendered with sample data, to a folder (HTML + text) so they can be opened in a browser or photographed.
// Nothing is sent. Usage: npx ts-node -r tsconfig-paths/register src/common/email-kit/preview-cli.ts <out-dir>
// The `cid:` logo is rewritten to a file next to the pages so that the preview shows it like a mail client would.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { samples } from './preview-samples';

const out = resolve(process.argv[2] ?? 'email-preview');
mkdirSync(out, { recursive: true });
copyFileSync(resolve(__dirname, '../../../assets/brand/humely-logo-email.png'), join(out, 'humely-logo.png'));
for (const [name, mail] of Object.entries(samples())) {
  writeFileSync(join(out, `${name}.html`), mail.html.replace(/cid:humely-logo@humely/g, 'humely-logo.png'));
  writeFileSync(join(out, `${name}.txt`), `Subject: ${mail.subject}\n\n${mail.text}\n`);
}
console.log(`${Object.keys(samples()).length} e-mails written to ${out}`);
