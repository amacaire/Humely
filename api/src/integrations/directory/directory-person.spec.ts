import { isImportable, pickerStatus } from './directory-person';

const person = { externalId: 'x1', email: 'a@x.fr', active: true };
const none = () => ({ active: new Set<string>(), removed: new Set<string>(), emailTaken: new Set<string>() });

describe('pickerStatus — opposition list (decision of 2026-12-11)', () => {
  it('a person erased at their request is shown as such and cannot be imported again', () => {
    const status = pickerStatus(person, { ...none(), erased: new Set(['x1']) });
    expect(status).toBe('ERASED');
    expect(isImportable(status)).toBe(false);
  });

  it('without the list, the picker reads as before', () => {
    expect(pickerStatus(person, none())).toBe('NEW');
    expect(pickerStatus(person, { ...none(), removed: new Set(['x1']) })).toBe('REMOVED_IN_HUMELY');
    expect(pickerStatus({ ...person, active: false }, none())).toBe('DISABLED');
  });

  it('a person still in Humely is « already here » even if an older homonym was erased', () => {
    expect(pickerStatus(person, { ...none(), active: new Set(['x1']), erased: new Set(['x1']) })).toBe('ALREADY_IN_HUMELY');
  });
});
