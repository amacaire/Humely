import { describe, expect, it } from 'vitest';
import { tenantChangedByOtherTab } from './tenant-conflict';

const user = (tenantId: unknown) => JSON.stringify({ id: 'u', tenantId });

describe('tenantChangedByOtherTab', () => {
  it('is a conflict when another tab stored a user of a different organisation', () => {
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: user('B') }, 'A')).toBe(true);
  });
  it('is not when the organisation is the same (a permissions refresh, a re-login)', () => {
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: user('A') }, 'A')).toBe(false);
  });
  it('ignores other keys, a removed value, and a tab that shows nothing yet', () => {
    expect(tenantChangedByOtherTab({ key: 'something_else', newValue: user('B') }, 'A')).toBe(false);
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: null }, 'A')).toBe(false);
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: user('B') }, null)).toBe(false);
    expect(tenantChangedByOtherTab({ key: null, newValue: user('B') }, 'A')).toBe(false);
  });
  it('never throws on garbage', () => {
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: '{not json' }, 'A')).toBe(false);
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: user(42) }, 'A')).toBe(false);
    expect(tenantChangedByOtherTab({ key: 'humely_user', newValue: 'null' }, 'A')).toBe(false);
  });
});
