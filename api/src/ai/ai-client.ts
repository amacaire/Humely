import OpenAI from 'openai';

// Reached through OpenRouter's OpenAI-compatible API, not any provider's native API — see
// ai-assistant.service.ts's own module comment for why (a deliberate choice made with the user,
// trading provider-native features for being able to swap models freely through the OpenRouter
// catalogue). Shared by every AI entry point in this app (the chat assistant, the one-shot
// "Générer avec l'IA" template generator) so they never drift onto different models/keys.
// Single model for every AI entry point, images included (its OpenRouter input_modalities are
// text, image and video, and it declares tools + tool_choice, which the forced-tool calls rely on).
export const AI_MODEL = 'nvidia/nemotron-3.5-super-vl:free';

export function createOpenRouterClient(): OpenAI {
  return new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: { 'HTTP-Referer': 'https://humely.io', 'X-Title': 'Assistant Humely' },
  });
}
