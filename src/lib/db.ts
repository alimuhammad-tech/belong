import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '@/generated/prisma/client';
import { getServerEnv } from '@/lib/env';

const globalForPrisma = globalThis as unknown as {
  prismaPool?: Pool;
  prismaClient?: PrismaClient;
};

/**
 * Returns the bounded server-side Prisma client singleton.
 */
export function getDb(): PrismaClient {
  if (globalForPrisma.prismaClient) {
    return globalForPrisma.prismaClient;
  }

  const { DATABASE_URL } = getServerEnv();
  if (!DATABASE_URL) {
    throw new Error('DATABASE_URL is not configured');
  }

  const pool =
    globalForPrisma.prismaPool ??
    new Pool({
      connectionString: DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000,
    });

  if (!globalForPrisma.prismaPool) {
    pool.on('error', (err) => {
      console.error('[db] unexpected idle pool error:', err.message);
    });
    globalForPrisma.prismaPool = pool;
  }

  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });
  globalForPrisma.prismaClient = client;

  return client;
}
