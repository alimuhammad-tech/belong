import 'server-only';
import { Prisma } from '@/generated/prisma/client';
import { getDb } from '@/lib/db';
import type { EnqueueOutboxJobInput, OutboxJobDto } from './notifications.types';

function toOutboxJobDto(row: {
  id: string;
  type: string;
  dedupeKey: string;
  payload: Prisma.JsonValue;
  attempts: number;
  maxAttempts: number;
  nextRunAt: Date;
  status: 'pending' | 'processing' | 'succeeded' | 'failed';
  lastError: string | null;
  createdAt: Date;
}): OutboxJobDto {
  return {
    id: row.id,
    type: row.type,
    dedupeKey: row.dedupeKey,
    payload: (row.payload as Record<string, unknown>) ?? {},
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    nextRunAt: row.nextRunAt.toISOString(),
    status: row.status,
    lastError: row.lastError,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface NotificationsRepository {
  enqueue(input: EnqueueOutboxJobInput): Promise<void>;
  claimDueJobs(limit: number, now: Date): Promise<OutboxJobDto[]>;
  markSucceeded(jobId: string): Promise<void>;
  markFailedOrRetry(params: {
    jobId: string;
    attempts: number;
    maxAttempts: number;
    now: Date;
    errorMessage: string;
  }): Promise<'retried' | 'failed'>;
  retryFailedJob(jobId: string, now?: Date): Promise<OutboxJobDto | null>;
}

export const prismaNotificationsRepository: NotificationsRepository = {
  async enqueue(input) {
    const db = getDb();
    try {
      await db.outboxJob.create({
        data: {
          type: input.type,
          dedupeKey: input.dedupeKey,
          payload: input.payload as Prisma.InputJsonValue,
          maxAttempts: input.maxAttempts ?? 5,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return;
      }
      throw error;
    }
  },

  async claimDueJobs(limit, now) {
    const db = getDb();
    const bounded = Math.min(Math.max(1, Math.trunc(limit)), 100);
    const leaseUntil = new Date(now.getTime() + 2 * 60 * 1000);

    return db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          type: string;
          dedupe_key: string;
          payload: Prisma.JsonValue;
          attempts: number;
          max_attempts: number;
          next_run_at: Date;
          status: 'pending' | 'processing' | 'succeeded' | 'failed';
          last_error: string | null;
          created_at: Date;
        }>
      >(Prisma.sql`
        SELECT id, type, dedupe_key, payload, attempts, max_attempts, next_run_at, status, last_error, created_at
        FROM "outbox_jobs"
        WHERE (status = 'pending' AND next_run_at <= ${now})
           OR (status = 'processing' AND lease_until IS NOT NULL AND lease_until <= ${now})
        ORDER BY next_run_at ASC
        LIMIT ${bounded}
        FOR UPDATE SKIP LOCKED
      `);

      const claimed: OutboxJobDto[] = [];
      for (const r of rows) {
        if (r.status === 'processing') {
          const nextAttempts = r.attempts + 1;
          if (nextAttempts >= r.max_attempts) {
            await tx.outboxJob.update({
              where: { id: r.id },
              data: {
                status: 'failed',
                attempts: nextAttempts,
                leaseUntil: null,
                lastError: 'Worker lease expired after max attempts.',
              },
            });
            continue;
          }
          const updated = await tx.outboxJob.update({
            where: { id: r.id },
            data: { status: 'processing', attempts: nextAttempts, leaseUntil },
          });
          claimed.push(toOutboxJobDto(updated));
          continue;
        }

        const updated = await tx.outboxJob.update({
          where: { id: r.id },
          data: { status: 'processing', leaseUntil },
        });
        claimed.push(toOutboxJobDto(updated));
      }
      return claimed;
    });
  },

  async markSucceeded(jobId) {
    const db = getDb();
    await db.outboxJob.update({
      where: { id: jobId },
      data: { status: 'succeeded', leaseUntil: null, lastError: null },
    });
  },

  async markFailedOrRetry({ jobId, attempts, maxAttempts, now, errorMessage }) {
    const db = getDb();
    const nextAttempts = attempts + 1;
    const exhausted = nextAttempts >= maxAttempts;
    const backoffMs = Math.min(3_600_000, 30_000 * 2 ** nextAttempts);
    const nextRunAt = new Date(now.getTime() + backoffMs);

    await db.outboxJob.update({
      where: { id: jobId },
      data: {
        attempts: nextAttempts,
        status: exhausted ? 'failed' : 'pending',
        leaseUntil: null,
        nextRunAt,
        lastError: errorMessage.slice(0, 300),
      },
    });

    return exhausted ? 'failed' : 'retried';
  },

  async retryFailedJob(jobId, now = new Date()) {
    const db = getDb();
    const existing = await db.outboxJob.findUnique({ where: { id: jobId } });
    if (!existing || existing.status !== 'failed') {
      return null;
    }
    const updated = await db.outboxJob.update({
      where: { id: jobId },
      data: {
        status: 'pending',
        attempts: 0,
        nextRunAt: now,
        leaseUntil: null,
        lastError: null,
      },
    });
    return toOutboxJobDto(updated);
  },
};
