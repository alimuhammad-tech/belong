import 'server-only';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import { getDb } from '@/lib/db';
import { getServerEnv } from '@/lib/env';
import {
  prismaNotificationsRepository,
  type NotificationsRepository,
} from './notifications.repository';
import type {
  EmailSender,
  EnqueueOutboxJobInput,
  OutboxJobDto,
  ProcessOutboxResult,
} from './notifications.types';

async function resolveRecipientEmail(job: OutboxJobDto): Promise<string | null> {
  if (typeof job.payload.recipientEmail === 'string' && job.payload.recipientEmail.includes('@')) {
    return job.payload.recipientEmail;
  }
  const orderId = typeof job.payload.orderId === 'string' ? job.payload.orderId : null;
  let userId = typeof job.payload.userId === 'string' ? job.payload.userId : null;
  if (!userId && orderId) {
    const order = await getDb().order.findUnique({
      where: { id: orderId },
      select: { userId: true },
    });
    userId = order?.userId ?? null;
  }
  if (!userId) {
    return null;
  }
  const env = getServerEnv();
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data } = await admin.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

const runtimeEmailSender: EmailSender = {
  async send(job) {
    const env = getServerEnv();
    if (!env.SMTP_HOST) {
      if (env.NODE_ENV === 'production') {
        throw new Error('SMTP_HOST is not configured in production.');
      }
      console.info(`[notifications] dev log delivery ${job.id} (${job.type})`);
      return;
    }

    const to = await resolveRecipientEmail(job);
    if (!to) {
      throw new Error(`Unable to resolve recipient email for outbox job ${job.id}.`);
    }

    const port = env.SMTP_PORT ?? 587;
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      ...(env.SMTP_USER && env.SMTP_PASS
        ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
        : {}),
    });

    await transporter.sendMail({
      from: env.EMAIL_FROM ?? 'no-reply@belong.bags',
      to,
      subject: `BELONG notification: ${job.type}`,
      text: `Event: ${job.type}\nReference: ${job.dedupeKey}\nDetails: ${JSON.stringify(job.payload)}`,
    });
  },
};

export interface NotificationsDependencies {
  repository: NotificationsRepository;
  sender?: EmailSender;
}

const defaultDeps: NotificationsDependencies = {
  repository: prismaNotificationsRepository,
  sender: runtimeEmailSender,
};

export async function enqueueNotificationJob(
  input: EnqueueOutboxJobInput,
  deps: NotificationsDependencies = defaultDeps,
): Promise<void> {
  await deps.repository.enqueue(input);
}

/**
 * Claims due outbox jobs with SKIP LOCKED and processes them with durable retry/backoff (S14 / T13).
 */
export async function processOutboxJobs(
  options: { limit?: number; now?: Date } = {},
  deps: NotificationsDependencies = defaultDeps,
): Promise<ProcessOutboxResult> {
  const now = options.now ?? new Date();
  const limit = options.limit ?? 25;
  const sender = deps.sender ?? runtimeEmailSender;

  const jobs = await deps.repository.claimDueJobs(limit, now);
  let succeeded = 0;
  let retried = 0;
  let failed = 0;

  for (const job of jobs) {
    try {
      await sender.send(job);
      await deps.repository.markSucceeded(job.id);
      succeeded += 1;
    } catch (error) {
      const outcome = await deps.repository.markFailedOrRetry({
        jobId: job.id,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
        now,
        errorMessage: error instanceof Error ? error.message : 'Unknown delivery error',
      });
      if (outcome === 'failed') {
        failed += 1;
      } else {
        retried += 1;
      }
    }
  }

  return {
    claimed: jobs.length,
    succeeded,
    retried,
    failed,
  };
}
