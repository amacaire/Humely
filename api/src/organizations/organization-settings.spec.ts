import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { COUNTRY_DEFAULT_TIME_ZONE, ISO_COUNTRIES, countryForTimeZone, isCountryCode, isTimeZone } from '../common/geo';
import { renderCourseInviteEmail } from '../training/course-invite-email';
import { renderLeagueRecapEmail } from '../gamification/league-recap-email';
import { EMAIL_LOGO_CID, decodeLogo, isPrintableLogo, publicLogoPath } from './branding';
import { deletionNameMatches } from './deletion-confirmation';
import { CreateOrganizationDto, RequestDeletionDto, SecurityPolicyDto, UpdateOrganizationDto } from './dto';
import { DEFAULT_SENDING_HOURS, isWithinSendingWindow, localWeekdayHour, sanitizeSendingHours, sendingHoursError } from '../common/sending-window';
import { sanitizeContacts } from './contacts';
import { renderSecurityAlertEmail } from './security-alert-email';
import { flattenValidationErrors } from '../common/validation-errors';
import { buildTeachableMoment } from '../learning/engine';
import { DEFAULT_GAMIFICATION_SETTINGS, cseNotice, employeeNotice, noticeToText } from '../gamification/engine';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const WEBP = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

const errorsOf = async (cls: new () => object, body: object) => (await validate(plainToInstance(cls, body), { whitelist: true, forbidNonWhitelisted: true })).flatMap((e) => Object.values(e.constraints ?? {}));

describe('Countries and time zones (Paramètres → Général)', () => {
  it('accepts ISO 3166-1 alpha-2 codes only — never "other", which overflowed the varchar(2) column (500)', () => {
    expect(isCountryCode('FR')).toBe(true);
    expect(isCountryCode('BE')).toBe(true);
    expect(isCountryCode('other')).toBe(false);
    expect(isCountryCode('fr')).toBe(false);
    expect(isCountryCode('ZZ')).toBe(false);
    expect(ISO_COUNTRIES.every((c) => c.length === 2)).toBe(true);
    expect(new Set(ISO_COUNTRIES).size).toBe(ISO_COUNTRIES.length);
  });

  it('accepts IANA time zones only', () => {
    expect(isTimeZone('Europe/Paris')).toBe(true);
    expect(isTimeZone('America/Toronto')).toBe(true);
    expect(isTimeZone('UTC')).toBe(true);
    expect(isTimeZone('Paris')).toBe(false);
    expect(isTimeZone('')).toBe(false);
    expect(isTimeZone('Europe/' + 'x'.repeat(70))).toBe(false);
    expect(isTimeZone(42)).toBe(false);
  });

  it('suggests a valid zone for each mapped country, and maps a browser zone back to its country', () => {
    for (const [country, zone] of Object.entries(COUNTRY_DEFAULT_TIME_ZONE)) {
      expect(isCountryCode(country)).toBe(true);
      expect(isTimeZone(zone)).toBe(true);
    }
    expect(countryForTimeZone('Europe/Brussels')).toBe('BE');
    expect(countryForTimeZone('Europe/Paris')).toBe('FR');
    expect(countryForTimeZone('Asia/Kathmandu')).toBeNull();
  });
});

describe('UpdateOrganizationDto', () => {
  it('trims the name and bounds it (2–120), in French', async () => {
    const dto = plainToInstance(UpdateOrganizationDto, { name: '  Acme   SAS  ' });
    expect(dto.name).toBe('Acme SAS');
    expect(await errorsOf(UpdateOrganizationDto, { name: '   ' })).toContain('Le nom de l’organisation est obligatoire.');
    expect((await errorsOf(UpdateOrganizationDto, { name: 'x'.repeat(121) })).join(' ')).toMatch(/120 caractères/);
    expect(await errorsOf(UpdateOrganizationDto, { name: 'Acme' })).toEqual([]);
  });

  it('refuses an unknown country or time zone with a readable message', async () => {
    expect(await errorsOf(UpdateOrganizationDto, { country: 'other' })).toEqual(['Pays inconnu : choisissez un pays de la liste.']);
    expect((await errorsOf(UpdateOrganizationDto, { timezone: 'Paris' })).join(' ')).toMatch(/Fuseau horaire inconnu/);
    expect(await errorsOf(UpdateOrganizationDto, { country: 'CA', timezone: 'America/Toronto' })).toEqual([]);
  });

  it('no longer accepts sector or company size (they had no effect)', async () => {
    expect((await errorsOf(UpdateOrganizationDto, { industry: 'Fintech' })).join(' ')).toMatch(/should not exist/);
    expect((await errorsOf(UpdateOrganizationDto, { companySize: '11-50' })).join(' ')).toMatch(/should not exist/);
  });

  it('CreateOrganizationDto applies the same name rule', async () => {
    expect((await errorsOf(CreateOrganizationDto, { name: 'x' })).join(' ')).toMatch(/au moins 2/);
    expect(await errorsOf(CreateOrganizationDto, { name: 'Filiale Belgique' })).toEqual([]);
  });

  it('RequestDeletionDto needs the typed name and a password', async () => {
    expect((await errorsOf(RequestDeletionDto, { confirmName: 'Acme' })).join(' ')).toMatch(/mot de passe/);
    expect(await errorsOf(RequestDeletionDto, { confirmName: 'Acme', password: 'secret' })).toEqual([]);
  });
});

describe('Deletion confirmation', () => {
  it('matches the exact name, ignoring case and extra spaces, never a partial one', () => {
    expect(deletionNameMatches('acme  sas ', 'Acme SAS')).toBe(true);
    expect(deletionNameMatches('Acme', 'Acme SAS')).toBe(false);
    expect(deletionNameMatches('', 'Acme SAS')).toBe(false);
    expect(deletionNameMatches(undefined, 'Acme SAS')).toBe(false);
    expect(deletionNameMatches('', '')).toBe(false);
  });
});

describe('Organisation logo (branding)', () => {
  it('decodes the stored data URL with a version that follows the content', () => {
    const logo = decodeLogo(PNG)!;
    expect(logo.mime).toBe('image/png');
    expect(logo.bytes.length).toBeGreaterThan(0);
    expect(logo.version).toMatch(/^[0-9a-f]{12}$/);
    expect(decodeLogo(PNG)!.version).toBe(logo.version);
    expect(decodeLogo(null)).toBeNull();
    expect(decodeLogo('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(publicLogoPath('org-1', logo)).toBe(`/public/branding/org-1/logo?v=${logo.version}`);
  });

  it('only PNG and JPEG go into e-mails and PDFs (WebP is not shown by Outlook nor drawn by pdfkit)', () => {
    expect(isPrintableLogo(decodeLogo(PNG))).toBe(true);
    expect(isPrintableLogo(decodeLogo(WEBP))).toBe(false);
    expect(isPrintableLogo(null)).toBe(false);
  });

  it('the course e-mail embeds the logo inline (cid:), never as a remote image, and shows the Humely mark, embedded the same way, without it', () => {
    const base = { orgName: 'Acme', firstName: 'Camille', courseTitle: 'Phishing', url: 'https://app.example.com/cours/t' };
    const withLogo = renderCourseInviteEmail({ ...base, logoCid: EMAIL_LOGO_CID }).html;
    expect(withLogo).toContain(`src="cid:${EMAIL_LOGO_CID}"`);
    expect(withLogo).toContain('alt="Acme"');
    expect(withLogo).not.toMatch(/<img[^>]+src="https?:/);
    // Without an organisation logo the message carries Humely's own mark, embedded the same way — still nothing remote.
    expect([...renderCourseInviteEmail(base).html.matchAll(/<img[^>]*src="([^"]*)"/gi)].map((m) => m[1])).toEqual(['cid:humely-logo@humely']);
  });

  it('the League recap embeds the logo the same way', () => {
    const html = renderLeagueRecapEmail({
      orgName: 'Acme', firstName: 'Camille', seasonLabel: 'mars 2026', nextSeasonLabel: 'avril 2026', score: 10, previousScore: 0, actions: [], rank: null, onPodium: false, title: false,
      collective: null, teamChallenges: [], spaceUrl: 'https://api.example.com/go', unsubscribeUrl: 'https://app.example.com/recap/t', logoCid: EMAIL_LOGO_CID,
    }).html;
    expect(html).toContain(`src="cid:${EMAIL_LOGO_CID}"`);
  });
});

describe('Organisation contacts', () => {
  it('stores known keys only, cleaned and bounded', () => {
    expect(sanitizeContacts({ securityContact: '  securite@acme.fr \n', dpoContact: 'dpo@acme.fr', other: 'x' })).toEqual({ securityContact: 'securite@acme.fr', dpoContact: 'dpo@acme.fr' });
    expect(sanitizeContacts({ securityContact: '', dpoContact: 42 })).toEqual({});
    expect(sanitizeContacts(null)).toEqual({});
    expect(sanitizeContacts({ securityContact: 'x'.repeat(500) }).securityContact).toHaveLength(200);
  });

  it('validates them: free text for security, an e-mail for the DPO, null removes', async () => {
    expect(await errorsOf(UpdateOrganizationDto, { securityContact: 'Équipe SSI, poste 4242', dpoContact: 'dpo@acme.fr' })).toEqual([]);
    expect(await errorsOf(UpdateOrganizationDto, { securityContact: null, dpoContact: null })).toEqual([]);
    expect((await errorsOf(UpdateOrganizationDto, { dpoContact: 'pas-un-email' })).join(' ')).toMatch(/adresse e-mail valide/);
    expect((await errorsOf(UpdateOrganizationDto, { securityContact: 'ab' })).join(' ')).toMatch(/au moins 3/);
  });

  it('the post-simulation page shows the organisation contact first, then the older per-page one', () => {
    const scenario = { hasScenario: false, hasLandingPage: false };
    const base = { scenario, path: 'CLICKED' as const, locale: 'fr' as const, organizationName: 'Acme' };
    expect(buildTeachableMoment({ ...base, securityContact: 'securite@acme.fr', settings: { securityTeamContact: 'ancien@acme.fr' } }).moment.actions.reporting.contact).toBe('securite@acme.fr');
    expect(buildTeachableMoment({ ...base, settings: { securityTeamContact: 'ancien@acme.fr' } }).moment.actions.reporting.contact).toBe('ancien@acme.fr');
    expect(buildTeachableMoment({ ...base }).moment.actions.reporting.contact).toBeNull();
  });

  it('the privacy notices name the DPO when it is set', () => {
    const ctx = { orgName: 'Acme', settings: { ...DEFAULT_GAMIFICATION_SETTINGS }, minGroupSize: 5, record: {} };
    expect(noticeToText(employeeNotice({ ...ctx, dpoContact: 'dpo@acme.fr' }, { forEmployees: true }))).toContain('Pour les exercer : dpo@acme.fr');
    expect(noticeToText(cseNotice({ ...ctx, dpoContact: 'dpo@acme.fr' }))).toContain('Contact : dpo@acme.fr');
    expect(noticeToText(employeeNotice(ctx))).toContain('[contact du DPO ou du référent RGPD]');
  });
});

describe('Validation errors per field', () => {
  it('keeps the joined messages and adds the first one per field, nested paths included', () => {
    const out = flattenValidationErrors([
      { property: 'country', constraints: { a: 'Pays inconnu.' }, children: [] },
      { property: 'timezone', constraints: { a: 'Fuseau inconnu.', b: 'Trop long.' }, children: [] },
      { property: 'contacts', children: [{ property: 'dpo', constraints: { a: 'E-mail invalide.' }, children: [] }] },
    ] as never);
    expect(out.messages).toEqual(['Pays inconnu.', 'Fuseau inconnu.', 'Trop long.', 'E-mail invalide.']);
    expect(out.fields).toEqual({ country: 'Pays inconnu.', timezone: 'Fuseau inconnu.', 'contacts.dpo': 'E-mail invalide.' });
  });
});

describe('Sending hours of automatic reminders', () => {
  const week = { days: [1, 2, 3, 4, 5], start: 9, end: 18 };
  it('reads the weekday and hour in the organisation time zone', () => {
    // Monday 5 January 2026, 08:30 UTC = 09:30 Paris = 03:30 Montreal.
    const at = new Date('2026-01-05T08:30:00Z');
    expect(localWeekdayHour(at, 'Europe/Paris')).toEqual({ weekday: 1, hour: 9 });
    expect(localWeekdayHour(at, 'America/Montreal')).toEqual({ weekday: 1, hour: 3 });
  });

  it('lets a reminder leave only on working days and hours, local time', () => {
    expect(isWithinSendingWindow(new Date('2026-01-05T08:30:00Z'), 'Europe/Paris', week)).toBe(true);
    expect(isWithinSendingWindow(new Date('2026-01-05T08:30:00Z'), 'America/Montreal', week)).toBe(false);
    expect(isWithinSendingWindow(new Date('2026-01-05T17:00:00Z'), 'Europe/Paris', week)).toBe(false);
    expect(isWithinSendingWindow(new Date('2026-01-10T10:00:00Z'), 'Europe/Paris', week)).toBe(false);
    expect(isWithinSendingWindow(new Date('2026-01-10T10:00:00Z'), 'Europe/Paris', { days: [6], start: 8, end: 12 })).toBe(true);
    // An unreadable zone is read as UTC (callers pass safeTimeZone anyway): 09:30 UTC on a Monday is inside.
    expect(isWithinSendingWindow(new Date('2026-01-05T09:30:00Z'), 'Not/AZone', week)).toBe(true);
  });

  it('validates and sanitises the setting (default Monday–Friday 9 h–18 h)', () => {
    expect(sanitizeSendingHours({})).toEqual(DEFAULT_SENDING_HOURS);
    expect(sanitizeSendingHours({ days: [5, 1, 1], start: 8, end: 20 })).toEqual({ days: [1, 5], start: 8, end: 20 });
    expect(sendingHoursError({ days: [], start: 9, end: 18 })).toMatch(/au moins un jour/);
    expect(sendingHoursError({ days: [1], start: 9, end: 10 })).toMatch(/au moins 2 heures/);
    expect(sendingHoursError({ days: [8], start: 9, end: 18 })).toMatch(/au moins un jour/);
    expect(sendingHoursError({ days: [1], start: 9.5, end: 18 })).toMatch(/heures pleines/);
    expect(sendingHoursError(week)).toBeNull();
  });

  it('is accepted by PATCH /organizations/me, refused when invalid', async () => {
    expect(await errorsOf(UpdateOrganizationDto, { sendingHours: week })).toEqual([]);
    expect((await errorsOf(UpdateOrganizationDto, { sendingHours: { days: [], start: 9, end: 18 } })).join(' ')).toMatch(/au moins un jour/);
  });
});

describe('Security policy has its own endpoint', () => {
  it('PATCH /organizations/me no longer takes requireMfa; SecurityPolicyDto does', async () => {
    expect((await errorsOf(UpdateOrganizationDto, { requireMfa: true })).join(' ')).toMatch(/should not exist/);
    expect(await errorsOf(SecurityPolicyDto, { requireMfa: true })).toEqual([]);
    expect((await errorsOf(SecurityPolicyDto, { requireMfa: 'yes' })).join(' ')).toMatch(/vraie ou fausse/);
  });
});

describe('Security alert e-mail', () => {
  it('says what happened, who, when, with the link in clear and nothing remote', () => {
    const m = renderSecurityAlertEmail({ orgName: 'Acme <script>', title: 'Double authentification n’est plus obligatoire', lines: ['Les membres peuvent se connecter sans MFA.'], actorEmail: 'owner@acme.fr', at: new Date('2026-03-01T10:00:00Z'), url: 'https://app.example.com/settings/organization/security' });
    expect(m.subject).toBe('[Sécurité] Acme <script> · Double authentification n’est plus obligatoire');
    expect(m.html).toContain('Acme &lt;script&gt;');
    expect(m.html).toContain('owner@acme.fr');
    expect(m.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull();
    expect(m.text).toContain('https://app.example.com/settings/organization/security');
    expect(() => renderSecurityAlertEmail({ orgName: 'A', title: 't', lines: [], actorEmail: 'a@b.c', at: new Date(), url: 'javascript:alert(1)' })).toThrow();
  });
});
