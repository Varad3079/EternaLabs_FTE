import { Pool } from 'pg';
import { env } from '../config/env';

let pool: Pool | null = null;

export const getPgPool = (): Pool | null => {
  if (pool) {
    return pool;
  }

  if (!env.databaseUrl) {
    return null;
  }

  pool = new Pool({
    connectionString: env.databaseUrl,
    max: 10,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  });

  return pool;
};

