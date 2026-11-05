import OpenAI from 'openai';

// Reached through OpenRouter's OpenAI-compatible API, not any provider's native API — see
// ai-assistant.service.ts's own module comment for why (a deliberate choice made with the user,
// trading provider-native features for being able to swap models freely through the OpenRouter
// catalogue). Shared by every AI entry point in this app (the chat assistant, the one-shot
// "Générer avec l'IA" template generator) so they never drift onto different models/keys.
export const AI_MODEL = 'nvidia/nemotron-3-super-120b-a12b:free';

// Vision-capable fallback for the one entry point that needs to read an attached image (the "Générer
// avec l'IA" template generator, when the person attaches a reference screenshot) — AI_MODEL itself
// is text-only (OpenRouter's own catalogue lists nvidia/nemotron-3-super-120b-a12b's input_modalities
// as just `["text"]`). Kept on the free tier like AI_MODEL. Verified directly against OpenRouter
// (not just going by the catalogue's declared capabilities) to both honor a forced `tool_choice` with
// an image attached and actually stay available: the free Gemma 4 vision models looked right on paper
// (both declare `tool_choice`) but return a persistent 429 from their shared Google AI Studio pool —
// this one doesn't.
export const AI_VISION_MODEL = 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free';

export function createOpenRouterClient(): OpenAI {
  return new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: { 'HTTP-Referer': 'https://humely.io', 'X-Title': 'Assistant Humely' },
  });
}
