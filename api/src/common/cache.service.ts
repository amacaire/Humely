import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly client: Redis | null;

  constructor() {
    const redisUrl = process.env.REDIS_URL;
    const enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(redisUrl);
    this.client = enabled
      ? new Redis(redisUrl!, { lazyConnect: true, maxRetriesPerRequest: 1, retryStrategy: () => null })
      : null;
    this.client?.connect().catch((error) => this.logger.warn(`Redis cache unavailable: ${error.message}`));
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.client) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number) {
    if (!this.client) return;
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Cache is best-effort; a write failure should never break the request.
    }
  }

  async del(key: string) {
    if (!this.client) return;
    try {
      await this.client.del(key);
    } catch {
      // Best-effort.
    }
  }

  /** Deletes every key starting with `prefix` (SCAN in batches — never KEYS). Callers must always
   * pass a tenant-scoped prefix (e.g. `risk:organization:{orgId}:`). */
  async delByPrefix(prefix: string) {
    if (!this.client) return;
    try {
      let cursor = '0';
      do {
        const [next, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 200);
        cursor = next;
        if (keys.length > 0) await this.client.del(...keys);
      } while (cursor !== '0');
    } catch {
      // Best-effort, like every other cache operation.
    }
  }

  /** Called when an organisation's campaigns change state (launched, sent, deleted) or its onboarding completes — not on each
   * tracked open or click: those flushed the cache at the very moment of peak load, while the dashboard counts only campaigns
   * whose results are final (reports/measurement.ts), which a fresh click never changes. The 60 s lifetime bounds the rest. */
  async invalidateDashboard(organizationId: string) {
    await Promise.all((['7d', '30d', '90d'] as const).map((period) => this.del(`dashboard:${organizationId}:${period}`)));
  }

  async onModuleDestroy() {
    await this.client?.quit().catch(() => undefined);
  }
}
