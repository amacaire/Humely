import type { OrgLearningSettings, ReportingMethod } from './types';

const METHODS: ReportingMethod[] = ['REPORT_BUTTON', 'IT_SUPPORT', 'FORWARD', 'OTHER'];
const MAX_TEXT = 300;
const HEX = /^#[0-9a-fA-F]{6}$/;

function luminance(hex: string): number {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** WCAG contrast ratio between a colour and white (our text-on-accent colour). */
export function contrastWithWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

export const MIN_ACCENT_CONTRAST = 4.5;

export interface SettingsValidation {
  settings: OrgLearningSettings;
  errors: string[];
}

/** Drops ASCII control characters (code < 32 and DEL) and angle brackets. */
function cleanText(value: string): string {
  let out = '';
  for (const ch of value) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) out += ' ';
    else if (ch !== '<' && ch !== '>') out += ch;
  }
  return out.trim();
}

/** Whitelists and validates organisation branding — a customer can never break legibility or structure with it. */
export function sanitizeLearningSettings(raw: unknown): SettingsValidation {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const settings: OrgLearningSettings = {};
  const errors: string[] = [];
  const text = (key: string): string | undefined => {
    const value = input[key];
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value !== 'string') {
      errors.push(`${key} doit être un texte.`);
      return undefined;
    }
    const cleaned = cleanText(value);
    if (cleaned.length > MAX_TEXT) {
      errors.push(`${key} ne doit pas dépasser ${MAX_TEXT} caractères.`);
      return undefined;
    }
    return cleaned || undefined;
  };

  const method = input.reportingMethod;
  if (method !== undefined && method !== null && method !== '') {
    if (typeof method === 'string' && (METHODS as string[]).includes(method)) settings.reportingMethod = method as ReportingMethod;
    else errors.push('reportingMethod invalide.');
  }
  const contact = text('securityTeamContact');
  if (contact) settings.securityTeamContact = contact;
  const instructions = text('reportInstructions');
  if (instructions) settings.reportInstructions = instructions;
  const transparency = text('transparencyNote');
  if (transparency) settings.transparencyNote = transparency;

  const color = input.primaryColor;
  if (color !== undefined && color !== null && color !== '') {
    if (typeof color !== 'string' || !HEX.test(color)) errors.push('primaryColor doit être une couleur hexadécimale (#RRGGBB).');
    else if (contrastWithWhite(color) < MIN_ACCENT_CONTRAST) errors.push(`Cette couleur manque de contraste avec le texte blanc (ratio ${contrastWithWhite(color).toFixed(1)}, minimum ${MIN_ACCENT_CONTRAST}).`);
    else settings.primaryColor = color.toLowerCase();
  }
  return { settings, errors };
}
