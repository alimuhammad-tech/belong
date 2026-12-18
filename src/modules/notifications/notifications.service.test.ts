import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { enqueueNotificationJob, processOutboxJobs } from './notifications.service';
import type { NotificationsRepository } from './notifications.repository';
import type { OutboxJobDto } from './notifications.types';

function makeJob(overrides: Partial<OutboxJobDto> = {}): OutboxJobDto {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    type: 'order.confirmed',
    dedupeKey: 'order.confirmed:order-1',
    payload: { orderId: 'order-1', userId: 'user-1' },
    attempts: 1,
    maxAttempts: 5,
    nextRunAt: '2026-01-01T00:00:00.000Z',
    status: 'processing',
    lastError: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('notifications.service (T13)', () => {
  it('enqueues notification job via repository', async () => {
    const enqueue = vi.fn().mockResolvedValue(undefined);
    const repository: NotificationsRepository = {
      enqueue,
      claimDueJobs: vi.fn(),
      markSucceeded: vi.fn(),
      markFailedOrRetry: vi.fn(),
      retryFailedJob: vi.fn(),
    };

    await enqueueNotificationJob(
      {
        type: 'order.confirmed',
        dedupeKey: 'order.confirmed:order-1',
        payload: { orderId: 'order-1' },
      },
      { repository },
    );

    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledWith({
      type: 'order.confirmed',
      dedupeKey: 'order.confirmed:order-1',
      payload: { orderId: 'order-1' },
    });
  });

  it('marks job succeeded when email delivery succeeds', async () => {
    const job = makeJob();
    const markSucceeded = vi.fn().mockResolvedValue(undefined);
    const markFailedOrRetry = vi.fn();

    const result = await processOutboxJobs(
      { limit: 10, now: new Date('2026-01-01T00:00:00.000Z') },
      {
        repository: {
          enqueue: vi.fn(),
          claimDueJobs: vi.fn().mockResolvedValue([job]),
          markSucceeded,
          markFailedOrRetry,
          retryFailedJob: vi.fn(),
        },
        sender: { send: vi.fn().mockResolvedValue(undefined) },
      },
    );

    expect(result).toEqual({ claimed: 1, succeeded: 1, retried: 0, failed: 0 });
    expect(markSucceeded).toHaveBeenCalledWith(job.id);
    expect(markFailedOrRetry).not.toHaveBeenCalled();
  });

  it('schedules retry on transient email outage and marks failed when maxAttempts reached', async () => {
    const retryJob = makeJob({ attempts: 1, maxAttempts: 5 });
    const exhaustedJob = makeJob({
      id: '22222222-2222-4222-8222-222222222222',
      attempts: 5,
      maxAttempts: 5,
    });

    const markFailedOrRetry = vi
      .fn()
      .mockResolvedValueOnce('retried')
      .mockResolvedValueOnce('failed');

    const result = await processOutboxJobs(
      { limit: 10, now: new Date('2026-01-01T00:00:00.000Z') },
      {
        repository: {
          enqueue: vi.fn(),
          claimDueJobs: vi.fn().mockResolvedValue([retryJob, exhaustedJob]),
          markSucceeded: vi.fn(),
          markFailedOrRetry,
          retryFailedJob: vi.fn(),
        },
        sender: { send: vi.fn().mockRejectedValue(new Error('SMTP timeout')) },
      },
    );

    expect(result).toEqual({ claimed: 2, succeeded: 0, retried: 1, failed: 1 });
    expect(markFailedOrRetry).toHaveBeenCalledTimes(2);
    expect(markFailedOrRetry).toHaveBeenNthCalledWith(1, {
      jobId: retryJob.id,
      attempts: 1,
      maxAttempts: 5,
      now: new Date('2026-01-01T00:00:00.000Z'),
      errorMessage: 'SMTP timeout',
    });
    expect(markFailedOrRetry).toHaveBeenNthCalledWith(2, {
      jobId: exhaustedJob.id,
      attempts: 5,
      maxAttempts: 5,
      now: new Date('2026-01-01T00:00:00.000Z'),
      errorMessage: 'SMTP timeout',
    });
  });
});
