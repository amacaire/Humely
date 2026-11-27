import { buildGroupsHistory, type GroupHistoryRow } from './group-history';

const row = (groupId: string, date: string, score: number | null, measured = 5, suppressed = false): GroupHistoryRow => ({ groupId, date, score, measured, suppressed });
const visible = (...ids: string[]) => new Set(ids);

describe('buildGroupsHistory', () => {
  it('turns the risk index into a maturity, oldest first', () => {
    const [series] = buildGroupsHistory([row('a', '2026-11-02', 30), row('a', '2026-11-01', 40)], visible('a'), 3);
    expect(series.points).toEqual([{ date: '2026-11-01', maturity: 60 }, { date: '2026-11-02', maturity: 70 }]);
  });

  it('never lists a group that is hidden today, whatever its past', () => {
    const result = buildGroupsHistory([row('a', '2026-11-01', 40), row('hidden', '2026-11-01', 40, 9)], visible('a'), 3);
    expect(result.map((s) => s.groupId)).toEqual(['a']);
    expect(JSON.stringify(result)).not.toContain('hidden');
  });

  it('drops a past day measured on fewer people than the threshold', () => {
    const [series] = buildGroupsHistory([row('a', '2026-10-01', 20, 2), row('a', '2026-11-01', 40, 3)], visible('a'), 3);
    expect(series.points.map((p) => p.date)).toEqual(['2026-11-01']);
  });

  it('drops a day flagged suppressed and a day without a score — a missing measure is never a point, never 0', () => {
    const result = buildGroupsHistory([row('a', '2026-10-01', 40, 9, true), row('a', '2026-10-02', null, 9), row('a', '2026-10-03', 0, 9)], visible('a'), 3);
    expect(result[0].points).toEqual([{ date: '2026-10-03', maturity: 100 }]);
  });

  it('omits a group left with no point at all', () => {
    expect(buildGroupsHistory([row('a', '2026-11-01', null)], visible('a'), 3)).toEqual([]);
  });

  it('uses the threshold it is given (raised since the day was calculated)', () => {
    expect(buildGroupsHistory([row('a', '2026-11-01', 40, 4)], visible('a'), 5)).toEqual([]);
  });

  it('carries nothing but the date and the maturity', () => {
    const [series] = buildGroupsHistory([row('a', '2026-11-01', 40, 4)], visible('a'), 3);
    expect(Object.keys(series)).toEqual(['groupId', 'points']);
    expect(Object.keys(series.points[0]).sort()).toEqual(['date', 'maturity']);
  });
});
