/**
 * The API compiles to ES2023, where a class field declared without a value (`minGroupSize?: number;`) still becomes an OWN property of every
 * instance, set to `undefined`. The global ValidationPipe turns each body into an instance of its DTO class, so a body that left a field out
 * reached the service carrying that field as `undefined` — and `{ ...current, ...dto }` then wiped the stored value. Saving only the group
 * threshold under Paramètres › Risque humain erased the results retention period that way (audit of the Configuration, 2026-12-11).
 *
 * This removes those keys, through nested DTOs and arrays of them, so "not sent" means "not there" again. `null` stays: it is a value the
 * client chose. Arrays keep their length (an `undefined` element is not dropped). Dates and binary data are left untouched.
 * Pure on purpose (no Nest import): Jest cannot load @nestjs/common.
 */
export function dropUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    for (const item of value) dropUndefined(item);
    return value;
  }
  if (value === null || typeof value !== 'object' || value instanceof Date || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value;
  for (const key of Object.keys(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (child === undefined) delete (value as Record<string, unknown>)[key];
    else dropUndefined(child);
  }
  return value;
}
