import { MASKED_ADDRESS, redactForModel } from './model-payload-guard';

describe('redactForModel', () => {
  it('keeps aggregates untouched', () => {
    const aggregate = { overview: { state: 'READY', hero: { score: 42, trend: 'UP' } }, items: [{ title: 'Former', affected: 12, affectedHidden: false }] };
    expect(redactForModel(aggregate)).toEqual(aggregate);
  });

  it('drops personal keys at any depth, whatever their case', () => {
    const out = redactForModel({ a: { Email: 'x', nested: [{ firstName: 'A', lastName: 'B', score: 3 }] }, attentionEmployees: [{ id: 1 }], kept: 1 });
    expect(out).toEqual({ a: { nested: [{ score: 3 }] }, kept: 1 });
  });

  it('masks an e-mail address hidden inside a text', () => {
    const out = redactForModel({ reason: 'Contactez alice.martin@example.com puis bob@corp.fr' }) as { reason: string };
    expect(out.reason).toBe(`Contactez ${MASKED_ADDRESS} puis ${MASKED_ADDRESS}`);
    expect(JSON.stringify(out)).not.toContain('@');
  });

  it('never mutates its input', () => {
    const input = { email: 'a@b.co', nested: { employees: [1] } };
    const snapshot = JSON.stringify(input);
    redactForModel(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('passes primitives and null through, and stops on absurd nesting', () => {
    expect(redactForModel(null)).toBeNull();
    expect(redactForModel(7)).toBe(7);
    let deep: Record<string, unknown> = { v: 1 };
    for (let i = 0; i < 40; i += 1) deep = { child: deep };
    expect(() => redactForModel(deep)).not.toThrow();
  });
});
