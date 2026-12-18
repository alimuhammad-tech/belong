export type OutboxJobStatus = 'pending' | 'processing' | 'succeeded' | 'failed';

export interface EnqueueOutboxJobInput {
  type: string;
  dedupeKey: string;
  payload: Record<string, string | number | boolean | null>;
  maxAttempts?: number;
}

export interface OutboxJobDto {
  id: string;
  type: string;
  dedupeKey: string;
  payload: Record<string, unknown>;
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  status: OutboxJobStatus;
  lastError: string | null;
  createdAt: string;
}

export interface EmailSender {
  send(job: OutboxJobDto): Promise<void>;
}

export interface ProcessOutboxResult {
  claimed: number;
  succeeded: number;
  retried: number;
  failed: number;
}
