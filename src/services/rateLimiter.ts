import { getRedisClient } from '../redis/redisClient';

export class OrderRateLimiter {
  private readonly redis = getRedisClient();
  private readonly key: string;

  constructor(key = 'order-rate', private readonly windowMs = 60_000) {
    this.key = `rate:${key}`;
  }

  async consume(limit: number): Promise<boolean> {
    const now = Date.now();
    const minScore = now - this.windowMs;

    await this.redis.zremrangebyscore(this.key, 0, minScore);
    const current = await this.redis.zcard(this.key);
    if (current >= limit) {
      return false;
    }
    await this.redis.zadd(this.key, now, `${now}-${Math.random()}`);
    await this.redis.pexpire(this.key, this.windowMs);
    return true;
  }
}

