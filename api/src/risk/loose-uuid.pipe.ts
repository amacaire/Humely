import { BadRequestException, PipeTransform } from '@nestjs/common';

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Shape-only UUID check (seeded demo ids like 0000…0001 are not RFC-4122 versioned, so ParseUUIDPipe rejects them).
 * Anything that passes is still only ever used in tenant-scoped, parameterised queries. */
export class LooseUuidPipe implements PipeTransform<string | undefined, string | undefined> {
  constructor(private readonly optional = false) {}
  transform(value: string | undefined) {
    if (value === undefined || value === '') {
      if (this.optional) return undefined;
      throw new BadRequestException('Identifiant invalide.');
    }
    if (!UUID_SHAPE.test(value)) throw new BadRequestException('Identifiant invalide.');
    return value;
  }
}
