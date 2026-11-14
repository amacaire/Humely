import type { CourseItem } from './course-content';
import { ActivityTemplateError, activityFingerprints, cleanValue, expandPattern, instantiateActivity, isAdvancedActivity, itemFingerprint, validateParameters, type ActivityParameter } from './course-activity';

const hotspot = (): CourseItem => ({
  id: 'hotspot-1', type: 'EMAIL_HOTSPOT', title: 'Examinez ce message', instruction: 'Cliquez sur ce qui vous semble suspect.', mode: 'explore',
  zones: [
    { id: 'z1', text: 'Alexandre Petit — Président <a.petit@entreprise-groupe.fr>', field: 'sender', clickable: true, suspicious: true, label: 'Domaine imité', explanation: 'Le domaine de l’entreprise est entreprise-groupe.com, pas .fr.' },
    { id: 'z2', text: 'Bonjour,', field: 'body', clickable: false, suspicious: false, label: '', explanation: '' },
    { id: 'z3', text: 'Alexandre Petit', field: 'body', clickable: false, suspicious: false, label: '', explanation: '' },
  ],
});
const dirigeant: ActivityParameter = { key: 'dirigeant', label: 'Nom du dirigeant', hint: '', kind: 'person', defaultValue: 'Alexandre Petit', maxLength: 60, aliases: [{ literal: 'a.petit', pattern: '{initial:lower}.{last:ascii:lower}' }] };
const entreprise: ActivityParameter = { key: 'entreprise', label: 'Domaine de l’entreprise', hint: '', kind: 'text', defaultValue: 'entreprise-groupe', maxLength: 40, aliases: [] };

describe('expandPattern', () => {
  it('uses the whole value, the first name, the last name and the initial of a typed name', () => {
    expect(expandPattern('{value}', 'Marc Durand')).toBe('Marc Durand');
    expect(expandPattern('{first} {last}', 'Marc Durand')).toBe('Marc Durand');
    expect(expandPattern('{initial}', 'Marc Durand')).toBe('M');
  });
  it('applies the modifiers in order: lower, upper, ascii (accents and spaces gone)', () => {
    expect(expandPattern('{initial:lower}.{last:ascii:lower}', 'Alexandre Petit')).toBe('a.petit');
    expect(expandPattern('{initial:ascii:lower}.{last:ascii:lower}', 'Élodie Le Gall')).toBe('e.legall');
    expect(expandPattern('{last:ascii:lower}', 'Élodie Le Gall')).toBe('legall');
    expect(expandPattern('{first:upper}', 'marc durand')).toBe('MARC');
  });
  it('leaves any other braces alone', () => expect(expandPattern('{inconnu} {value}', 'Marc')).toBe('{inconnu} Marc'));
});

describe('cleanValue', () => {
  it('trims, collapses spaces and strips markup, control characters and braces', () => {
    expect(cleanValue('  Acme   <b>Corp</b>  {{x}} ', entreprise)).toBe('Acme bCorp/b x');
    expect(cleanValue('Acme\u0007\nCorp', entreprise)).toBe('Acme Corp');
  });
  it('refuses an empty, a missing, a too long, or (for a person) a one-word value', () => {
    expect(() => cleanValue('   ', entreprise)).toThrow(ActivityTemplateError);
    expect(() => cleanValue(undefined, entreprise)).toThrow(ActivityTemplateError);
    expect(() => cleanValue('x'.repeat(41), entreprise)).toThrow(/40 caractères/);
    expect(() => cleanValue('Marc', dirigeant)).toThrow(/prénom et le nom/);
    expect(cleanValue('Marc Durand', dirigeant)).toBe('Marc Durand');
  });
});

describe('instantiateActivity', () => {
  it('replaces the literal everywhere in the texts, and the derived forms with it', () => {
    const copy = instantiateActivity(hotspot(), [dirigeant, entreprise], { dirigeant: 'Marc Durand', entreprise: 'acme' }, 'new-id') as ReturnType<typeof hotspot> & { zones: Array<{ text: string; explanation: string }> };
    expect(copy.zones[0].text).toBe('Marc Durand — Président <m.durand@acme.fr>');
    expect(copy.zones[0].explanation).toBe('Le domaine de l’entreprise est acme.com, pas .fr.');
    expect(copy.zones[2].text).toBe('Marc Durand');
  });

  it('gets a new id, and never touches structure (ids, types, modes, fields)', () => {
    const copy = instantiateActivity(hotspot(), [dirigeant], { dirigeant: 'Marc Durand' }, 'new-id') as unknown as { id: string; type: string; mode: string; zones: Array<{ id: string; field: string }> };
    expect(copy.id).toBe('new-id');
    expect(copy.type).toBe('EMAIL_HOTSPOT');
    expect(copy.mode).toBe('explore');
    expect(copy.zones.map((z) => z.id)).toEqual(['z1', 'z2', 'z3']);
    expect(copy.zones[0].field).toBe('sender');
  });

  it('keeps the defaults when no value is given, and does not alter the template it was made from', () => {
    const template = hotspot();
    const before = JSON.stringify(template);
    const copy = instantiateActivity(template, [dirigeant, entreprise], {}, 'x');
    expect(JSON.stringify({ ...copy, id: 'hotspot-1' })).toBe(before);
    instantiateActivity(template, [dirigeant], { dirigeant: 'Marc Durand' }, 'y');
    expect(JSON.stringify(template)).toBe(before);
  });

  it('replaces in one pass: a new value containing another literal is never rewritten again', () => {
    const copy = instantiateActivity(hotspot(), [dirigeant, entreprise], { dirigeant: 'Alexandre Petit', entreprise: 'entreprise-groupe-bis' }, 'x') as unknown as { zones: Array<{ text: string }> };
    expect(copy.zones[0].text).toContain('entreprise-groupe-bis.fr');
    expect(copy.zones[0].text).not.toContain('entreprise-groupe-bis-bis');
  });

  it('rejects an invalid value instead of producing an activity', () => {
    expect(() => instantiateActivity(hotspot(), [dirigeant], { dirigeant: 'Marc' }, 'x')).toThrow(ActivityTemplateError);
  });

  it('produces an item the studio accepts, and rejects one it would refuse (a text beyond its limit)', () => {
    const long: ActivityParameter = { ...entreprise, maxLength: 120, defaultValue: 'entreprise-groupe' };
    const tooLong = 'x'.repeat(110);
    const item = { ...hotspot(), title: 'Examinez ce message de entreprise-groupe'.padEnd(150, ' ').trimEnd() } as CourseItem;
    expect(() => instantiateActivity(item, [long], { entreprise: tooLong }, 'x')).not.toThrow();
    const nearLimit = { ...hotspot(), title: `${'a'.repeat(185)} entreprise-groupe` } as CourseItem;
    expect(() => instantiateActivity(nearLimit, [long], { entreprise: tooLong }, 'x')).toThrow(/Activité invalide/);
  });
});

describe('validateParameters', () => {
  const ok = [{ key: 'dirigeant', label: 'Nom du dirigeant', kind: 'person', defaultValue: 'Alexandre Petit', aliases: [{ literal: 'a.petit', pattern: '{initial:lower}.{last:ascii:lower}' }] }, { key: 'entreprise', label: 'Entreprise', defaultValue: 'entreprise-groupe' }];

  it('accepts well-formed parameters and returns them with their defaults filled in', () => {
    const [first, second] = validateParameters(ok, hotspot());
    expect(first).toMatchObject({ key: 'dirigeant', kind: 'person', maxLength: 60, hint: '' });
    expect(second).toMatchObject({ key: 'entreprise', kind: 'text', aliases: [] });
  });

  it('accepts no parameters at all', () => {
    expect(validateParameters(undefined, hotspot())).toEqual([]);
    expect(validateParameters([], hotspot())).toEqual([]);
  });

  it('allows at most five', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ key: `p${i}`, label: 'L', defaultValue: 'Bonjour,' }));
    expect(() => validateParameters(six, hotspot())).toThrow(/Au plus 5/);
  });

  it('refuses a default that is not in the activity, so a parameter can never be a no-op by mistake', () => {
    expect(() => validateParameters([{ key: 'x', label: 'X', defaultValue: 'introuvable' }], hotspot())).toThrow(/n’apparaît pas/);
  });

  it('refuses a derived form that does not follow from the default', () => {
    expect(() => validateParameters([{ key: 'd', label: 'D', kind: 'person', defaultValue: 'Alexandre Petit', aliases: [{ literal: 'a.petit', pattern: '{first:lower}.{last:lower}' }] }], hotspot())).toThrow(/donne « alexandre.petit »/);
  });

  it('refuses bad keys, duplicate keys, unknown kinds and absurd lengths', () => {
    const p = (extra: object) => [{ key: 'a', label: 'A', defaultValue: 'Bonjour,', ...extra }];
    expect(() => validateParameters(p({ key: 'A b' }), hotspot())).toThrow(/clé/);
    expect(() => validateParameters([...p({}), ...p({})], hotspot())).toThrow(/déjà utilisée/);
    expect(() => validateParameters(p({ kind: 'nombre' }), hotspot())).toThrow(/type inconnu/);
    expect(() => validateParameters(p({ maxLength: 500 }), hotspot())).toThrow(/longueur/);
    expect(() => validateParameters('oui', hotspot())).toThrow(/liste attendue/);
  });

  it('refuses a default shorter than two characters (it would match everywhere)', () => {
    expect(() => validateParameters([{ key: 'a', label: 'A', defaultValue: 'a' }], hotspot())).toThrow(/au moins 2/);
  });
});

describe('itemFingerprint', () => {
  it('is the same for the same activity under another id (a duplicated activity), and differs when anything in it changes', () => {
    const a = hotspot();
    expect(itemFingerprint({ ...a, id: 'another' })).toBe(itemFingerprint(a));
    const changed = { ...a, title: 'Autre titre' } as CourseItem;
    expect(itemFingerprint(changed)).not.toBe(itemFingerprint(a));
  });

  it('does not depend on the order of the keys', () => {
    const a = hotspot() as unknown as Record<string, unknown>;
    const reversed = Object.fromEntries(Object.entries(a).reverse()) as unknown as CourseItem;
    expect(itemFingerprint(reversed)).toBe(itemFingerprint(hotspot()));
  });

  it('sees a change deep inside (a single zone flag)', () => {
    const a = hotspot() as unknown as { zones: Array<{ suspicious: boolean }> };
    const b = JSON.parse(JSON.stringify(a)) as typeof a;
    b.zones[1].suspicious = true;
    expect(itemFingerprint(b as never)).not.toBe(itemFingerprint(a as never));
  });
});

describe('activityFingerprints', () => {
  it('lists only the interactive activities of a course', () => {
    const text: CourseItem = { id: 't', type: 'KEY_POINT', title: 'T', body: 'B' };
    expect(activityFingerprints([text, hotspot()])).toEqual([itemFingerprint(hotspot())]);
    expect(activityFingerprints([text])).toEqual([]);
    expect(isAdvancedActivity(hotspot())).toBe(true);
    expect(isAdvancedActivity(text)).toBe(false);
  });
});
