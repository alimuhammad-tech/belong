import Link from 'next/link';
import { AdminRestrictedState, AdminShell } from '@/components/AdminShell';
import { formatInrFromPaise } from '@/lib/format';
import { getReportSummaryForAdmin } from '@/modules/admin';
import { requireAdminWithMfa } from '@/modules/identity';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  try {
    await requireAdminWithMfa();
  } catch {
    return <AdminRestrictedState />;
  }

  const summary = await getReportSummaryForAdmin();

  const kpis = [
    { label: 'Confirmed & Fulfilled Orders', value: String(summary.confirmedAndFulfilledOrders) },
    { label: 'Gross Sales', value: formatInrFromPaise(summary.grossSalesPaise) },
    { label: 'Succeeded Refunds', value: formatInrFromPaise(summary.succeededRefundsPaise) },
    { label: 'Failed Outbox Jobs', value: String(summary.failedOutboxJobs) },
    { label: 'COD Discrepancies', value: String(summary.codDiscrepancies) },
  ];

  return (
    <AdminShell
      activePath="/admin"
      title="Operations Overview"
      subtitle="Live metrics guarded by administrator MFA (aal2)."
      actions={
        <a
          href="/api/v1/admin/reports/export"
          className="border border-[#f5f0e6] px-4 py-2 text-xs uppercase tracking-[0.16em] text-[#f5f0e6] hover:bg-[#f5f0e6] hover:text-[#0b0b0b]"
        >
          Export Orders CSV
        </a>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="border border-[#f5f0e6]/15 bg-[#141414] p-5">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#b5afa4]">{kpi.label}</p>
            <p className="mt-2 text-2xl font-medium">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          href="/admin/products"
          className="border border-[#f5f0e6]/15 bg-[#141414] p-6 transition hover:border-[#f5f0e6]/50"
        >
          <p className="text-xs uppercase tracking-[0.18em]">Products &amp; Media →</p>
          <p className="mt-2 text-xs text-[#b5afa4]">
            Create products, edit SKUs/prices, upload images to Cloudflare R2, and publish.
          </p>
        </Link>
        <Link
          href="/admin/orders"
          className="border border-[#f5f0e6]/15 bg-[#141414] p-6 transition hover:border-[#f5f0e6]/50"
        >
          <p className="text-xs uppercase tracking-[0.18em]">Orders →</p>
          <p className="mt-2 text-xs text-[#b5afa4]">
            Inspect order status, payment methods, totals, and export CSV reports.
          </p>
        </Link>
        <Link
          href="/admin/reviews"
          className="border border-[#f5f0e6]/15 bg-[#141414] p-6 transition hover:border-[#f5f0e6]/50"
        >
          <p className="text-xs uppercase tracking-[0.18em]">Reviews Moderation →</p>
          <p className="mt-2 text-xs text-[#b5afa4]">
            Approve or reject verified-purchase customer reviews.
          </p>
        </Link>
        <Link
          href="/admin/outbox"
          className="border border-[#f5f0e6]/15 bg-[#141414] p-6 transition hover:border-[#f5f0e6]/50"
        >
          <p className="text-xs uppercase tracking-[0.18em]">Outbox Jobs →</p>
          <p className="mt-2 text-xs text-[#b5afa4]">
            Monitor durable email notifications and retry failed delivery jobs.
          </p>
        </Link>
      </div>
    </AdminShell>
  );
}
