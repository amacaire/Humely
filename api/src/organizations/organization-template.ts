// Pure (Jest-testable): creating a client "from a model" — which settings of an existing organisation a new one may inherit.
//
// An ALLOW-LIST, never a copy of the row. A new client gets what is a working preference of the reseller; it never gets what belongs to the
// model's own client or needs a decision of its own:
//   copied   — sending hours, training settings (WITHOUT the mandatory-course list: those ids are the model's own courses), privacy settings,
//              Cyber League switches, the MFA requirement, the AI assistant switch.
//   NOT copied — SMTP and everything secret, the Microsoft connection, report recipients (e-mail addresses of the model's client), contacts,
//              the course e-mail texts (they carry the model's client's identity), the League "conformité France" dates (what THAT client told
//              ITS employees), the data-breach monitoring consent and Password Health's third-party switch (each client consents for itself),
//              logo, members, employees, campaigns, content.

import { copyLeagueSwitches, leagueSwitchesOf } from '../gamification/engine/settings';

export type TemplateSource = {
  sendingHours: unknown;
  trainingSettings: unknown;
  privacySettings: unknown;
  gamificationSettings: unknown;
  requireMfa: boolean;
  aiAssistantSettings: unknown;
};

export type TemplatePatch = {
  sendingHours?: unknown;
  trainingSettings?: unknown;
  privacySettings?: unknown;
  gamificationSettings?: unknown;
  requireMfa?: boolean;
  aiAssistantSettings?: unknown;
};

const isFilled = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value as object).length > 0;

/** The values to write on the new organisation, and what was applied (in the words the reseller sees). Settings still at their defaults are skipped. */
export function buildTemplatePatch(source: TemplateSource, now: Date = new Date()): { patch: TemplatePatch; applied: string[] } {
  const patch: TemplatePatch = {};
  const applied: string[] = [];
  if (isFilled(source.sendingHours)) { patch.sendingHours = source.sendingHours; applied.push('Horaires d’envoi'); }
  if (isFilled(source.trainingSettings)) {
    // The course ids belong to the model's own custom courses: they would point at nothing (or at another client's content) in the new one.
    patch.trainingSettings = { ...(source.trainingSettings as object), mandatoryCourseIds: [] };
    applied.push('Réglages de formation (sans les cours obligatoires)');
  }
  if (isFilled(source.privacySettings)) { patch.privacySettings = source.privacySettings; applied.push('Confidentialité des chiffres'); }
  // The switches only: the new client's League starts today if it is on, never on the model's activation date.
  if (isFilled(source.gamificationSettings)) { patch.gamificationSettings = copyLeagueSwitches(source.gamificationSettings, undefined, now); applied.push('Cyber League'); }
  if (source.requireMfa) { patch.requireMfa = true; applied.push('Double authentification obligatoire'); }
  if (isFilled(source.aiAssistantSettings)) { patch.aiAssistantSettings = source.aiAssistantSettings; applied.push('Assistant Humely'); }
  return { patch, applied };
}

/** Column names the allow-list may touch — a test asserts nothing outside it can appear in a patch. */
export const TEMPLATE_COLUMNS = ['sendingHours', 'trainingSettings', 'privacySettings', 'gamificationSettings', 'requireMfa', 'aiAssistantSettings'] as const;

// ── Applying a model's settings to clients that ALREADY exist ───────────────────────────────────────────────────────────────────────────
//
// Narrower than creating from a model, on purpose: an existing client has its own data and its own people, and these settings are applied to it
// without it asking. Only what is a working preference and cannot hurt anyone is offered:
//   SENDING_HOURS — when automatic reminders may leave.        TRAINING — pass mark, dwell time, reminders (the client keeps ITS OWN mandatory-course list).
//   LEAGUE        — the Cyber League switches (never its "conformité France" dates: those are what THAT client told its employees).
// NOT offered, although a new client may inherit them: privacy (a shorter retention would pseudonymise a client's past results — irreversible), the
// MFA requirement (it would force every member of the client into enrollment), the AI assistant (it sends text to a third party), everything
// secret or personal.

export const BULK_SECTIONS = ['SENDING_HOURS', 'TRAINING', 'LEAGUE'] as const;
export type BulkSection = (typeof BULK_SECTIONS)[number];
export const BULK_SECTION_LABELS: Record<BulkSection, string> = { SENDING_HOURS: 'Horaires d’envoi', TRAINING: 'Réglages de formation', LEAGUE: 'Cyber League' };

export type BulkSettings = { sendingHours: unknown; trainingSettings: unknown; gamificationSettings: unknown };
export type BulkPatch = { sendingHours?: unknown; trainingSettings?: unknown; gamificationSettings?: unknown };

/** The sections asked for, known ones only, once each, in a fixed order. */
export function cleanSections(input: unknown): BulkSection[] {
  if (!Array.isArray(input)) return [];
  return BULK_SECTIONS.filter((s) => input.includes(s));
}

const stable = (value: unknown): string => JSON.stringify(value, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));

/**
 * What to write on one client so that it follows the model for the chosen sections — and only what would actually change. A model that has
 * nothing set for a section (still the defaults) does not reset the client: the section is listed in `missing` instead.
 */
export function buildBulkPatch(model: BulkSettings, target: BulkSettings, sections: BulkSection[], now: Date = new Date()): { patch: BulkPatch; changed: string[]; missing: string[] } {
  const patch: BulkPatch = {};
  const changed: string[] = [];
  const missing: string[] = [];
  const apply = (section: BulkSection, key: keyof BulkPatch, value: unknown, current: unknown) => {
    if (!isFilled(value)) { missing.push(BULK_SECTION_LABELS[section]); return; }
    if (stable(value) === stable(current)) return;
    patch[key] = value;
    changed.push(BULK_SECTION_LABELS[section]);
  };
  for (const section of sections) {
    if (section === 'SENDING_HOURS') apply(section, 'sendingHours', model.sendingHours, target.sendingHours);
    if (section === 'LEAGUE') {
      // Compared and copied by their switches: the client keeps its own activation date (copyLeagueSwitches).
      if (!isFilled(model.gamificationSettings)) missing.push(BULK_SECTION_LABELS[section]);
      else if (stable(leagueSwitchesOf(model.gamificationSettings)) !== stable(leagueSwitchesOf(target.gamificationSettings))) {
        patch.gamificationSettings = copyLeagueSwitches(model.gamificationSettings, target.gamificationSettings, now);
        changed.push(BULK_SECTION_LABELS[section]);
      }
    }
    if (section === 'TRAINING') {
      const own = (target.trainingSettings as { mandatoryCourseIds?: unknown } | null)?.mandatoryCourseIds;
      // The pass mark and the reminders follow the model; the list of mandatory courses stays the client's own (those ids are ITS courses).
      const value = isFilled(model.trainingSettings) ? { ...(model.trainingSettings as object), mandatoryCourseIds: Array.isArray(own) ? own : [] } : model.trainingSettings;
      apply(section, 'trainingSettings', value, target.trainingSettings);
    }
  }
  return { patch, changed, missing };
}
