// Org-level "Assistant Humely" on/off switch — same whitelist/drop-unknown-keys discipline as every
// other *Settings shape (training/engine/settings.ts, gamification/engine/settings.ts). The model and
// API key are server-global (see ANTHROPIC_API_KEY in api/.env), not part of this per-org shape.
//
// `showWidget` is deliberately independent of `enabled`: `enabled` is the real, server-enforced gate
// (AiAssistantEnabledGuard) on the chat endpoint and the template generator, while `showWidget` only
// hides the floating chat bubble everyone sees — "Générer avec l'IA" / "Optimiser le prompt" on
// template pages stay visible either way, since those aren't the floating widget. The widget is only
// ever actually shown when BOTH are true (see web/src/app/(app)/layout.tsx) — no point leaving a
// bubble up that errors on every click just because `showWidget` alone was left on.
export type AiAssistantSettings = { enabled: boolean; showWidget: boolean };

export const DEFAULT_AI_ASSISTANT_SETTINGS: AiAssistantSettings = { enabled: true, showWidget: true };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function sanitizeAiAssistantSettings(raw: unknown): { settings: AiAssistantSettings; errors: string[] } {
  const src = isPlainObject(raw) ? raw : {};
  const settings: AiAssistantSettings = { ...DEFAULT_AI_ASSISTANT_SETTINGS };
  if (typeof src.enabled === 'boolean') settings.enabled = src.enabled;
  if (typeof src.showWidget === 'boolean') settings.showWidget = src.showWidget;
  return { settings, errors: [] };
}

/**
 * A save from Paramètres › Assistant IA: the page sends only the switches it changed, so what was not sent keeps its stored value. Replacing
 * the whole shape from the body used to switch the assistant back ON when someone only hid the floating bubble (audit of the Configuration,
 * 2026-12-11). A switch sent with a wrong type is an error, not a silent default.
 */
export function mergeAiAssistantSettings(current: AiAssistantSettings, raw: unknown): { settings: AiAssistantSettings; errors: string[] } {
  if (!isPlainObject(raw)) return { settings: current, errors: ['Le corps de la requête doit être un objet.'] };
  const errors: string[] = [];
  const settings: AiAssistantSettings = { ...current };
  for (const key of ['enabled', 'showWidget'] as const) {
    if (raw[key] === undefined) continue;
    if (typeof raw[key] === 'boolean') settings[key] = raw[key];
    else errors.push(`« ${key} » doit valoir vrai ou faux.`);
  }
  return { settings, errors };
}
