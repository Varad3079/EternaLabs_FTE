import { config as loadEnv } from 'dotenv';

loadEnv();

export type AppEnv = {
  port: number;
  redisUrl?: string;
  databaseUrl?: string;
  queueName: string;
  maxConcurrentOrders: number;
  maxOrdersPerMinute: number;
};

const parseNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const resolvedEnv: AppEnv = {
  port: parseNumber(process.env.PORT, 3000),
  queueName: process.env.ORDER_QUEUE_NAME ?? 'order-execution',
  maxConcurrentOrders: parseNumber(process.env.MAX_CONCURRENT_ORDERS, 10),
  maxOrdersPerMinute: parseNumber(process.env.MAX_ORDERS_PER_MINUTE, 100)
};

if (process.env.REDIS_URL) {
  resolvedEnv.redisUrl = process.env.REDIS_URL;
}

if (process.env.DATABASE_URL) {
  resolvedEnv.databaseUrl = process.env.DATABASE_URL;
}

export const env: AppEnv = resolvedEnv;

