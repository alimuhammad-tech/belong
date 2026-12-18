import 'server-only';
import { AppError } from '@/lib/api-error';
import { getDb } from '@/lib/db';
import {
  requireAdminWithMfa,
  type IdentityDependencies,
} from '@/modules/identity/identity.service';
import { prismaNotificationsRepository } from '@/modules/notifications/notifications.repository';
import type { OutboxJobDto, OutboxJobStatus } from '@/modules/notifications/notifications.types';
import type { OrderStatus } from '@/modules/orders/orders.types';

export interface AdminOrderRowDto {
  id: string;
  orderNumber: string;
  userId: string;
  paymentMethod: string;
  status: OrderStatus;
  totalPaise: number;
  createdAt: string;
}

export interface AdminReportSummaryDto {
  confirmedAndFulfilledOrders: number;
  grossSalesPaise: number;
  succeededRefundsPaise: number;
  failedOutboxJobs: number;
  codDiscrepancies: number;
}

export interface AdminRepository {
  listOrders(params: {
    status?: OrderStatus;
    cursor?: string;
    limit: number;
  }): Promise<{ items: AdminOrderRowDto[]; nextCursor: string | null }>;
  listOutboxJobs(params: {
    status?: OutboxJobStatus;
    cursor?: string;
    limit: number;
  }): Promise<{ items: OutboxJobDto[]; nextCursor: string | null }>;
  getReportSummary(): Promise<AdminReportSummaryDto>;
}

export const prismaAdminRepository: AdminRepository = {
  async listOrders({ status, cursor, limit }) {
    const db = getDb();
    const rows = await db.order.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        orderNumber: true,
        userId: true,
        paymentMethod: true,
        status: true,
        totalPaise: true,
        createdAt: true,
      },
    });
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map((r) => ({
        id: r.id,
        orderNumber: r.orderNumber,
        userId: r.userId,
        paymentMethod: r.paymentMethod,
        status: r.status,
        totalPaise: Number(r.totalPaise),
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? last.id : null,
    };
  },

  async listOutboxJobs({ status, cursor, limit }) {
    const db = getDb();
    const rows = await db.outboxJob.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced.at(-1);

    return {
      items: sliced.map((r) => ({
        id: r.id,
        type: r.type,
        dedupeKey: r.dedupeKey,
        payload: (r.payload as Record<string, unknown>) ?? {},
        attempts: r.attempts,
        maxAttempts: r.maxAttempts,
        nextRunAt: r.nextRunAt.toISOString(),
        status: r.status,
        lastError: r.lastError,
        createdAt: r.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? last.id : null,
    };
  },

  async getReportSummary() {
    const db = getDb();
    const [orderAgg, refundAgg, failedOutboxJobs, codDiscrepancies] = await Promise.all([
      db.order.aggregate({
        where: { status: { in: ['confirmed', 'partially_fulfilled', 'fulfilled'] } },
        _count: { _all: true },
        _sum: { totalPaise: true },
      }),
      db.refund.aggregate({
        where: { status: 'succeeded' },
        _sum: { amountPaise: true },
      }),
      db.outboxJob.count({ where: { status: 'failed' } }),
      db.codRemittance.count({ where: { status: 'discrepancy' } }),
    ]);

    return {
      confirmedAndFulfilledOrders: orderAgg._count._all,
      grossSalesPaise: Number(orderAgg._sum.totalPaise ?? 0),
      succeededRefundsPaise: Number(refundAgg._sum.amountPaise ?? 0),
      failedOutboxJobs,
      codDiscrepancies,
    };
  },
};

export interface AdminDependencies {
  repository: AdminRepository;
  identityDeps?: IdentityDependencies;
}

const defaultDeps: AdminDependencies = {
  repository: prismaAdminRepository,
};

export async function listOrdersForAdmin(
  params: { status?: OrderStatus; cursor?: string; limit?: number },
  deps: AdminDependencies = defaultDeps,
) {
  await requireAdminWithMfa(deps.identityDeps);
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 25)), 100);
  return deps.repository.listOrders({ ...params, limit });
}

export async function listOutboxJobsForAdmin(
  params: { status?: OutboxJobStatus; cursor?: string; limit?: number },
  deps: AdminDependencies = defaultDeps,
) {
  await requireAdminWithMfa(deps.identityDeps);
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 25)), 100);
  return deps.repository.listOutboxJobs({ ...params, limit });
}

export async function getReportSummaryForAdmin(deps: AdminDependencies = defaultDeps) {
  await requireAdminWithMfa(deps.identityDeps);
  return deps.repository.getReportSummary();
}

export async function retryOutboxJobForAdmin(
  jobId: string,
  deps: AdminDependencies = defaultDeps,
): Promise<OutboxJobDto> {
  await requireAdminWithMfa(deps.identityDeps);
  const retried = await prismaNotificationsRepository.retryFailedJob(jobId);
  if (!retried) {
    throw new AppError(404, 'NOT_FOUND', 'Failed outbox job not found.');
  }
  return retried;
}

export async function exportOrdersCsvForAdmin(
  params: { status?: OrderStatus; limit?: number } = {},
  deps: AdminDependencies = defaultDeps,
): Promise<string> {
  await requireAdminWithMfa(deps.identityDeps);
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 100)), 500);
  const page = await deps.repository.listOrders({ status: params.status, limit });
  const header = 'id,order_number,user_id,payment_method,status,total_paise,created_at';
  const rows = page.items.map((o) =>
    [o.id, o.orderNumber, o.userId, o.paymentMethod, o.status, o.totalPaise, o.createdAt].join(','),
  );
  return [header, ...rows].join('\n');
}
