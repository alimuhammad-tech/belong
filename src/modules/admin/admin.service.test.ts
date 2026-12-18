import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { AppError } from '@/lib/api-error';
import {
  getReportSummaryForAdmin,
  listOrdersForAdmin,
  listOutboxJobsForAdmin,
  type AdminRepository,
} from './admin.service';
import type { IdentityDependencies } from '@/modules/identity/identity.service';

const customerDeps: IdentityDependencies = {
  getSessionUser: vi.fn().mockResolvedValue({
    userId: 'cust-1',
    email: 'customer@example.com',
    emailVerified: true,
    aal: 'aal1',
  }),
  repository: {
    findOrCreateCustomerProfile: vi.fn().mockResolvedValue({ id: 'cust-1', role: 'customer' }),
    listAddressesByUser: vi.fn(),
    createAddressForUser: vi.fn(),
    deleteAddressForUser: vi.fn(),
    createAuditLog: vi.fn(),
    listRecentAuditLogs: vi.fn(),
  },
};

const adminMfaDeps: IdentityDependencies = {
  getSessionUser: vi.fn().mockResolvedValue({
    userId: 'admin-1',
    email: 'admin@example.com',
    emailVerified: true,
    aal: 'aal2',
  }),
  repository: {
    findOrCreateCustomerProfile: vi.fn().mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    listAddressesByUser: vi.fn(),
    createAddressForUser: vi.fn(),
    deleteAddressForUser: vi.fn(),
    createAuditLog: vi.fn(),
    listRecentAuditLogs: vi.fn(),
  },
};

describe('admin.service (T15)', () => {
  it('blocks non-admin access and returns orders, outbox jobs, and report summary for admin MFA', async () => {
    const repo: AdminRepository = {
      listOrders: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'ord-1',
            orderNumber: 'BLG-2026-0001',
            userId: 'cust-1',
            paymentMethod: 'online',
            status: 'confirmed',
            totalPaise: 250000,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        nextCursor: null,
      }),
      listOutboxJobs: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'job-1',
            type: 'order.confirmed',
            dedupeKey: 'order.confirmed:ord-1',
            payload: { orderId: 'ord-1' },
            attempts: 5,
            maxAttempts: 5,
            nextRunAt: '2026-01-01T00:00:00.000Z',
            status: 'failed',
            lastError: 'SMTP down',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        nextCursor: null,
      }),
      getReportSummary: vi.fn().mockResolvedValue({
        confirmedAndFulfilledOrders: 12,
        grossSalesPaise: 1500000,
        succeededRefundsPaise: 50000,
        failedOutboxJobs: 1,
        codDiscrepancies: 0,
      }),
    };

    await expect(
      listOrdersForAdmin({}, { repository: repo, identityDeps: customerDeps }),
    ).rejects.toBeInstanceOf(AppError);

    const orders = await listOrdersForAdmin(
      { status: 'confirmed', limit: 200 },
      { repository: repo, identityDeps: adminMfaDeps },
    );
    expect(orders.items).toHaveLength(1);
    expect(repo.listOrders).toHaveBeenCalledWith({
      status: 'confirmed',
      limit: 100,
    });

    const jobs = await listOutboxJobsForAdmin(
      { status: 'failed' },
      { repository: repo, identityDeps: adminMfaDeps },
    );
    expect(jobs.items[0]?.status).toBe('failed');

    const summary = await getReportSummaryForAdmin({
      repository: repo,
      identityDeps: adminMfaDeps,
    });
    expect(summary.failedOutboxJobs).toBe(1);
    expect(summary.grossSalesPaise).toBe(1500000);
  });
});
