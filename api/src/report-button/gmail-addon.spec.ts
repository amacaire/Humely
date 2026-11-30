import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API_URL_PLACEHOLDER, REPORT_KEY_PLACEHOLDER, fillGmailAddon, gmailAddonDirectories, readGmailAddon } from './gmail-addon';

const KEY = 'abcdefghijklmnopqrstuvwxyz0123456789_-AB';
const sources = [
  { name: 'appsscript.json', content: `{ "logoUrl": "${API_URL_PLACEHOLDER}/addins/outlook/icons/icon-32.png" }` },
  { name: 'Code.gs', content: `var HUMELY_API_URL = '${API_URL_PLACEHOLDER}';\nvar HUMELY_REPORT_KEY = '${REPORT_KEY_PLACEHOLDER}';\nvar again = '${REPORT_KEY_PLACEHOLDER}';` },
];

describe('fillGmailAddon', () => {
  it('replaces the API address (scheme included) and the key, everywhere they appear', () => {
    const [json, script] = fillGmailAddon(sources, 'https://humely.exemple.fr', KEY);
    expect(json.content).toBe('{ "logoUrl": "https://humely.exemple.fr/addins/outlook/icons/icon-32.png" }');
    expect(script.content).toContain("var HUMELY_API_URL = 'https://humely.exemple.fr';");
    expect(script.content.match(new RegExp(KEY, 'g'))).toHaveLength(2);
    expect(script.content).not.toContain('REPLACE_WITH');
  });
  it('keeps an http address as it is (the page says it will not work in production)', () => {
    expect(fillGmailAddon(sources, 'http://192.168.1.195:3001', KEY)[1].content).toContain("'http://192.168.1.195:3001'");
  });
  it('never interpolates something that is not a key', () => {
    expect(() => fillGmailAddon(sources, 'https://x.fr', "short'; alert(1);//")).toThrow();
    expect(() => fillGmailAddon(sources, 'https://x.fr', 'a'.repeat(19))).toThrow();
  });
  it('touches nothing else in the files', () => {
    const [script] = fillGmailAddon([{ name: 'Code.gs', content: 'function onGmailMessageOpen() {}' }], 'https://x.fr', KEY);
    expect(script.content).toBe('function onGmailMessageOpen() {}');
  });
});

describe('readGmailAddon', () => {
  it('reads both files from the first directory that has them, and gives null when none does', () => {
    const root = mkdtempSync(join(tmpdir(), 'addon-'));
    try {
      const dir = join(root, 'integrations', 'gmail-addon');
      mkdirSync(dir, { recursive: true });
      expect(readGmailAddon([dir])).toBeNull();
      writeFileSync(join(dir, 'appsscript.json'), '{}');
      writeFileSync(join(dir, 'Code.gs'), 'x');
      expect(readGmailAddon([join(root, 'nowhere'), dir])?.map((f) => f.name)).toEqual(['appsscript.json', 'Code.gs']);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it('looks next to the repository root from a dev run and from a build', () => {
    const dirs = gmailAddonDirectories('/repo/api', '/repo/api/dist/report-button');
    expect(dirs[0]).toBe('/repo/integrations/gmail-addon');
    expect(dirs[2]).toBe('/repo/integrations/gmail-addon');
  });
});
