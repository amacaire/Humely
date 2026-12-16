import { sentinelProcessRole } from './sentinel.config';

describe('sentinelProcessRole (PERF-02)', () => {
  it('runs everything in the API by default, as before', () => {
    expect(sentinelProcessRole({})).toBe('all');
    expect(sentinelProcessRole({ REDIS_URL: 'redis://x' })).toBe('all');
  });
  it('makes the API a producer only when asked, and only with Redis (without it, jobs could reach no worker)', () => {
    expect(sentinelProcessRole({ SENTINEL_WORKER: 'external', REDIS_URL: 'redis://x' })).toBe('producer');
    expect(sentinelProcessRole({ SENTINEL_WORKER: 'external' })).toBe('all');
    expect(sentinelProcessRole({ SENTINEL_WORKER: 'external', REDIS_URL: 'redis://x', REDIS_ENABLED: 'false' })).toBe('all');
  });
  it('the worker process is a worker whatever else is set', () => {
    expect(sentinelProcessRole({ SENTINEL_PROCESS_ROLE: 'worker', SENTINEL_WORKER: 'external', REDIS_URL: 'redis://x' })).toBe('worker');
  });
});
