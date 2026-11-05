import { DEFAULT_AI_ASSISTANT_SETTINGS, sanitizeAiAssistantSettings } from './ai-assistant-settings';

describe('sanitizeAiAssistantSettings', () => {
  it('defaults to enabled for empty/garbage input', () => {
    for (const raw of [undefined, null, 'x', 42, []]) {
      expect(sanitizeAiAssistantSettings(raw)).toEqual({ settings: DEFAULT_AI_ASSISTANT_SETTINGS, errors: [] });
    }
  });

  it('accepts an explicit enabled value', () => {
    expect(sanitizeAiAssistantSettings({ enabled: false }).settings).toEqual({ enabled: false, showWidget: true });
    expect(sanitizeAiAssistantSettings({ enabled: true }).settings).toEqual({ enabled: true, showWidget: true });
  });

  it('accepts an explicit showWidget value, independent of enabled', () => {
    expect(sanitizeAiAssistantSettings({ showWidget: false }).settings).toEqual({ enabled: true, showWidget: false });
    expect(sanitizeAiAssistantSettings({ enabled: true, showWidget: false }).settings).toEqual({ enabled: true, showWidget: false });
  });

  it('drops unknown keys and a wrong type, keeping the default', () => {
    expect(sanitizeAiAssistantSettings({ enabled: 'nope', showWidget: 'nope', extra: 'ignored' }).settings).toEqual(DEFAULT_AI_ASSISTANT_SETTINGS);
  });
});
