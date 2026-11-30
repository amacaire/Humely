// The Gmail add-on of the report button, ready to paste. The two files live in `integrations/gmail-addon/` (the source of truth, deployed by hand on Google Apps Script);
// this fills in the two values the administrator would otherwise have to replace by hand — the API address and the organisation's key — and nothing else.
// Pure (no Nest, no disk): the reading of the files is in the controller, so that what is filled in can be tested alone.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const GMAIL_ADDON_FILES = ['appsscript.json', 'Code.gs'] as const;
/** The placeholders of the shipped files (the first one carries its scheme: it is replaced WHOLE by the API address, scheme included). */
export const API_URL_PLACEHOLDER = 'https://REPLACE_WITH_YOUR_HUMELY_API_URL';
export const REPORT_KEY_PLACEHOLDER = 'REPLACE_WITH_YOUR_REPORT_KEY';

export type AddonFile = { name: string; content: string };

/** The key as it may appear in a script: anything else is refused, never interpolated (same shape as the manifest's `?k=`). */
const KEY = /^[A-Za-z0-9_-]{20,200}$/;

export function fillGmailAddon(sources: AddonFile[], apiUrl: string, reportKey: string): AddonFile[] {
  if (!KEY.test(reportKey)) throw new Error('Invalid report key.');
  return sources.map(({ name, content }) => ({ name, content: content.split(API_URL_PLACEHOLDER).join(apiUrl).split(REPORT_KEY_PLACEHOLDER).join(reportKey) }));
}

/** Where the add-on's sources may be: next to the repository root from a dev run (api/), from a build (api/dist/…), or beside the working directory. First one that exists wins. */
export function gmailAddonDirectories(cwd = process.cwd(), dirname = __dirname): string[] {
  return [join(cwd, '..', 'integrations', 'gmail-addon'), join(cwd, 'integrations', 'gmail-addon'), join(dirname, '..', '..', '..', 'integrations', 'gmail-addon')];
}

/** The shipped files, unfilled — or null when this server does not carry them (the page then falls back to its manual instructions). */
export function readGmailAddon(directories = gmailAddonDirectories()): AddonFile[] | null {
  const dir = directories.find((d) => GMAIL_ADDON_FILES.every((f) => existsSync(join(d, f))));
  return dir ? GMAIL_ADDON_FILES.map((name) => ({ name, content: readFileSync(join(dir, name), 'utf8') })) : null;
}
