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
