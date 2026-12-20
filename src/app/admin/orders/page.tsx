import { AdminRestrictedState, AdminShell } from '@/components/AdminShell';
import { formatInrFromPaise } from '@/lib/format';
import { listOrdersForAdmin } from '@/modules/admin';
import { requireAdminWithMfa } from '@/modules/identity';

export const dynamic = 'force-dynamic';

export default async function AdminOrdersPage() {
  try {
    await requireAdminWithMfa();
  } catch {
    return <AdminRestrictedState />;
  }

  const page = await listOrdersForAdmin({ limit: 50 });

  return (
    <AdminShell
      activePath="/admin/orders"
      title="Orders"
      subtitle="Recent customer orders across online and COD payment methods."
      actions={
        <a
          href="/api/v1/admin/reports/export"
          className="border border-[#f5f0e6] px-4 py-2 text-xs uppercase tracking-[0.16em] hover:bg-[#f5f0e6] hover:text-[#0b0b0b]"
        >
          Export CSV
        </a>
      }
    >
      <div className="overflow-x-auto border border-[#f5f0e6]/15">
        <table className="w-full min-w-[700px] border-collapse text-left text-xs">
          <thead className="border-b border-[#f5f0e6]/15 bg-[#141414] uppercase tracking-[0.14em] text-[#b5afa4]">
            <tr>
              <th className="px-4 py-3">Order #</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f5f0e6]/10">
            {page.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#b5afa4]">
                  No orders yet.
                </td>
              </tr>
            ) : (
              page.items.map((order) => (
                <tr key={order.id} className="hover:bg-[#141414]/60">
                  <td className="px-4 py-3 font-medium">{order.orderNumber}</td>
                  <td className="px-4 py-3 uppercase tracking-[0.12em]">
                    {order.status.replaceAll('_', ' ')}
                  </td>
                  <td className="px-4 py-3 uppercase">{order.paymentMethod}</td>
                  <td className="px-4 py-3">{formatInrFromPaise(order.totalPaise)}</td>
                  <td className="px-4 py-3 text-[#b5afa4]">
                    {new Date(order.createdAt).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
