import { MAX_BULK_ORGANIZATIONS, bulkAuditMetadata, mfaRefusal, cleanSelection, newBatchId, previewHeadline, reasonOf, summarizeBulk } from './bulk-actions';

// Jest cannot load @nestjs/common: an HttpException is what matters only by its two methods, so a stand-in is enough.
const http = (status: number, response: unknown) => ({ getStatus: () => status, getResponse: () => response, message: typeof response === 'string' ? response : 'x' });
const ForbiddenException = function (r: unknown) { return http(403, r); } as unknown as new (r: unknown) => unknown;
const BadRequestException = function (r: unknown) { return http(400, r); } as unknown as new (r: unknown) => unknown;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('grouped actions: pure rules', () => {
  it('cleans a selection: well-formed ids only, no duplicate (case aside), order kept', () => {
    expect(cleanSelection([id(2).toUpperCase(), id(1), id(2), 3, '', null, ` ${id(1)} `, 'not-a-uuid', "1' or '1'='1"])).toEqual({ ids: [id(2), id(1)], tooMany: false });
    expect(cleanSelection('nope')).toEqual({ ids: [], tooMany: false });
    expect(cleanSelection(undefined).ids).toEqual([]);
  });

  it('caps the selection and says it was cut', () => {
    const many = Array.from({ length: MAX_BULK_ORGANIZATIONS + 5 }, (_, i) => id(i + 1));
    const cleaned = cleanSelection(many);
    expect(cleaned.ids).toHaveLength(MAX_BULK_ORGANIZATIONS);
    expect(cleaned.tooMany).toBe(true);
    expect(cleanSelection(many, 3)).toEqual({ ids: [id(1), id(2), id(3)], tooMany: true });
  });

  it('counts outcomes', () => {
    expect(summarizeBulk([{ outcome: 'OK' }, { outcome: 'OK' }, { outcome: 'REFUSED' }, { outcome: 'SKIPPED' }, { outcome: 'FAILED' }])).toEqual({ total: 5, ok: 2, skipped: 1, refused: 1, failed: 1 });
    expect(summarizeBulk([])).toEqual({ total: 0, ok: 0, skipped: 0, refused: 0, failed: 0 });
  });

  it('makes a fresh batch id each time', () => {
    expect(newBatchId()).toMatch(/^[0-9a-f-]{36}$/);
    expect(newBatchId()).not.toBe(newBatchId());
  });

  it('puts the batch id, the action and the outcome in every audit entry, and truncates the message', () => {
    const meta = bulkAuditMetadata('b-1', 'INVITE', { outcome: 'OK', message: 'x'.repeat(500) }, { role: 'ANALYST' });
    expect(meta).toMatchObject({ batchId: 'b-1', bulkAction: 'INVITE', outcome: 'OK', role: 'ANALYST' });
    expect((meta.message as string).length).toBe(300);
  });

  it('turns an HTTP refusal into a decision, with its sentence', () => {
    expect(reasonOf(new ForbiddenException('Seul un propriétaire peut agir sur un autre propriétaire.'))).toEqual({ message: 'Seul un propriétaire peut agir sur un autre propriétaire.', refused: true });
    expect(reasonOf(new BadRequestException('Adresse illisible.')).refused).toBe(true);
    expect(reasonOf(new ForbiddenException({ message: 'Dernier propriétaire.', code: 'LAST_OWNER_PROTECTED' })).message).toBe('Dernier propriétaire.');
  });

  it('never leaks an unexpected error: a generic sentence, counted as a fault', () => {
    const out = reasonOf(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2'));
    expect(out.refused).toBe(false);
    expect(out.message).not.toContain('hunter2');
    expect(reasonOf(null).refused).toBe(false);
  });

  it('writes the headline of a preview and of a real run', () => {
    const summary = { total: 4, ok: 2, skipped: 1, refused: 1, failed: 0 };
    expect(previewHeadline(summary, true)).toBe('Aperçu — rien n’a été modifié. 2 organisations seraient modifiées · 1 organisation n’aurait rien à changer · 1 organisation refuserait.');
    expect(previewHeadline({ total: 1, ok: 1, skipped: 0, refused: 0, failed: 0 }, true)).toBe('Aperçu — rien n’a été modifié. 1 organisation serait modifiée.');
    expect(previewHeadline(summary, false)).toBe('2 organisations modifiées · 1 organisation sans changement · 1 organisation refusée.');
    expect(previewHeadline({ total: 0, ok: 0, skipped: 0, refused: 0, failed: 0 }, true)).toBe('Aucune organisation sélectionnée.');
  });

  it('applies a client\'s MFA policy to what the reseller does there', () => {
    expect(mfaRefusal({ requireMfa: true }, false)).toContain('double authentification');
    expect(mfaRefusal({ requireMfa: true }, true)).toBeNull();
    expect(mfaRefusal({ requireMfa: false }, false)).toBeNull();
  });
});
