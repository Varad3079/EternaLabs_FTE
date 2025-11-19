import IORedis, { RedisOptions } from 'ioredis';
import RedisMock from 'ioredis-mock';
import { env } from '../config/env';

type RedisInstance = IORedis;

let redis: RedisInstance | null = null;

const buildOptions = (): RedisOptions => ({
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  enableOfflineQueue: true
});

export const getRedisClient = (): RedisInstance => {
  if (redis) {
    return redis;
  }

  redis = env.redisUrl ? new IORedis(env.redisUrl, buildOptions()) : (new RedisMock() as unknown as IORedis);
  return redis;
};

export const getRedisSubscriber = (): RedisInstance => {
  const base = getRedisClient();
  return env.redisUrl ? new IORedis(env.redisUrl, buildOptions()) : base.duplicate();
};

