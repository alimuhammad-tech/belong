import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { getReportSummaryForAdminMock } = vi.hoisted(() => ({
  getReportSummaryForAdminMock: vi.fn(),
}));

vi.mock('@/modules/admin', () => ({
  getReportSummaryForAdmin: getReportSummaryForAdminMock,
}));

import { GET } from './route';

describe('GET /api/v1/admin/reports/summary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns admin report summary', async () => {
    getReportSummaryForAdminMock.mockResolvedValue({
      confirmedAndFulfilledOrders: 5,
      grossSalesPaise: 500000,
      succeededRefundsPaise: 0,
      failedOutboxJobs: 0,
      codDiscrepancies: 0,
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.summary.confirmedAndFulfilledOrders).toBe(5);
  });
});
