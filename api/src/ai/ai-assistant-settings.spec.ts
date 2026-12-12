import { DEFAULT_AI_ASSISTANT_SETTINGS, mergeAiAssistantSettings, sanitizeAiAssistantSettings } from './ai-assistant-settings';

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

describe('mergeAiAssistantSettings', () => {
  const off = { enabled: false, showWidget: true };

  it('keeps what was not sent: hiding the bubble does not switch a disabled assistant back on', () => {
    expect(mergeAiAssistantSettings(off, { showWidget: false })).toEqual({ settings: { enabled: false, showWidget: false }, errors: [] });
    expect(mergeAiAssistantSettings(off, {})).toEqual({ settings: off, errors: [] });
  });

  it('applies what was sent', () => {
    expect(mergeAiAssistantSettings(off, { enabled: true }).settings).toEqual({ enabled: true, showWidget: true });
  });

  it('refuses a wrong type or a body that is not an object, instead of a silent default', () => {
    expect(mergeAiAssistantSettings(off, { enabled: 'yes' }).errors).toHaveLength(1);
    expect(mergeAiAssistantSettings(off, []).errors).toHaveLength(1);
    expect(mergeAiAssistantSettings(off, 'x').settings).toEqual(off);
  });

  it('ignores unknown keys', () => {
    expect(mergeAiAssistantSettings(off, { extra: 1 } as unknown)).toEqual({ settings: off, errors: [] });
  });
});
