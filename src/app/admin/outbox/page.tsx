import { AdminOutboxClient } from '@/components/AdminOutboxClient';
import { AdminRestrictedState, AdminShell } from '@/components/AdminShell';
import { listOutboxJobsForAdmin } from '@/modules/admin';
import { requireAdminWithMfa } from '@/modules/identity';

export const dynamic = 'force-dynamic';

export default async function AdminOutboxPage() {
  try {
    await requireAdminWithMfa();
  } catch {
    return <AdminRestrictedState />;
  }

  const page = await listOutboxJobsForAdmin({ limit: 50 });

  return (
    <AdminShell
      activePath="/admin/outbox"
      title="Notification Outbox"
      subtitle="Monitor durable transactional email jobs and manually retry failed deliveries."
    >
      <AdminOutboxClient initialJobs={page.items} />
    </AdminShell>
  );
}
