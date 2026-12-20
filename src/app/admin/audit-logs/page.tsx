import { AdminRestrictedState, AdminShell } from '@/components/AdminShell';
import { listAuditLogsForAdmin, requireAdminWithMfa } from '@/modules/identity';

export const dynamic = 'force-dynamic';

export default async function AdminAuditLogsPage() {
  try {
    await requireAdminWithMfa();
  } catch {
    return <AdminRestrictedState />;
  }

  const page = await listAuditLogsForAdmin(50);

  return (
    <AdminShell
      activePath="/admin/audit-logs"
      title="Audit Logs"
      subtitle="Append-only security and operations audit trail."
    >
      <div className="overflow-x-auto border border-[#f5f0e6]/15">
        <table className="w-full min-w-[700px] border-collapse text-left text-xs">
          <thead className="border-b border-[#f5f0e6]/15 bg-[#141414] uppercase tracking-[0.14em] text-[#b5afa4]">
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Actor Role</th>
              <th className="px-4 py-3">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f5f0e6]/10">
            {page.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-[#b5afa4]">
                  No audit log entries recorded yet.
                </td>
              </tr>
            ) : (
              page.items.map((log) => (
                <tr key={log.id} className="hover:bg-[#141414]/60">
                  <td className="px-4 py-3 font-medium">{log.action}</td>
                  <td className="px-4 py-3 text-[#b5afa4]">
                    {log.entityType} · {log.entityId.slice(0, 8)}
                  </td>
                  <td className="px-4 py-3 uppercase">{log.actorRole}</td>
                  <td className="px-4 py-3 text-[#b5afa4]">
                    {new Date(log.createdAt).toLocaleString('en-IN')}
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
