import { AdminReviewsClient } from '@/components/AdminReviewsClient';
import { AdminRestrictedState, AdminShell } from '@/components/AdminShell';
import { requireAdminWithMfa } from '@/modules/identity';
import { listReviewsForAdmin } from '@/modules/marketing';

export const dynamic = 'force-dynamic';

export default async function AdminReviewsPage() {
  try {
    await requireAdminWithMfa();
  } catch {
    return <AdminRestrictedState />;
  }

  const page = await listReviewsForAdmin({ limit: 50 });

  return (
    <AdminShell
      activePath="/admin/reviews"
      title="Reviews Moderation"
      subtitle="Approve or reject verified-purchase customer reviews."
    >
      <AdminReviewsClient initialReviews={page.items} />
    </AdminShell>
  );
}
