import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const useSsl = process.env.DATABASE_SSL === 'true';
    const connectionString = process.env.DATABASE_URL?.trim();

    global._postgresPool = new Pool({
      ...(connectionString
        ? { connectionString }
        : {
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
          }),
      max: Number(process.env.DB_POOL_MAX || 15),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export async function checkDatabaseConnection(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  await pool.query('SELECT 1');
  return { ok: true, latencyMs: Date.now() - start };
}

export const db = drizzle(pool, { schema });
