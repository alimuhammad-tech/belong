'use client';

import { useState } from 'react';
import type { OutboxJobDto } from '@/modules/notifications/notifications.types';

export function AdminOutboxClient({ initialJobs }: { initialJobs: OutboxJobDto[] }) {
  const [jobs, setJobs] = useState<OutboxJobDto[]>(initialJobs);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const retryJob = async (jobId: string) => {
    setBusyId(jobId);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/outbox-jobs/${jobId}/retry`, { method: 'POST' });
      const data = (await res.json()) as { job?: OutboxJobDto; error?: { message?: string } };
      if (!res.ok || !data.job) {
        setError(data.error?.message ?? 'Unable to retry outbox job.');
        return;
      }
      setJobs((prev) => prev.map((j) => (j.id === jobId ? data.job! : j)));
    } catch {
      setError('Network error while retrying job.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      {error ? (
        <p
          role="alert"
          className="mb-4 border border-red-400/40 bg-red-950/40 p-3 text-xs text-red-200"
        >
          {error}
        </p>
      ) : null}

      <div className="overflow-x-auto border border-[#f5f0e6]/15">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead className="border-b border-[#f5f0e6]/15 bg-[#141414] uppercase tracking-[0.14em] text-[#b5afa4]">
            <tr>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Attempts</th>
              <th className="px-4 py-3">Last Error</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f5f0e6]/10">
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#b5afa4]">
                  No notification outbox jobs recorded yet.
                </td>
              </tr>
            ) : (
              jobs.map((job) => (
                <tr key={job.id} className="hover:bg-[#141414]/60">
                  <td className="px-4 py-3">
                    <p className="font-medium">{job.type}</p>
                    <p className="text-[11px] text-[#b5afa4]">{job.dedupeKey}</p>
                  </td>
                  <td className="px-4 py-3 uppercase tracking-[0.12em]">{job.status}</td>
                  <td className="px-4 py-3">
                    {job.attempts} / {job.maxAttempts}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-[#b5afa4]">
                    {job.lastError ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    {job.status === 'failed' ? (
                      <button
                        type="button"
                        disabled={busyId === job.id}
                        onClick={() => void retryJob(job.id)}
                        className="border border-[#f5f0e6]/40 px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] hover:border-[#f5f0e6] disabled:opacity-40"
                      >
                        {busyId === job.id ? 'Retrying...' : 'Retry'}
                      </button>
                    ) : (
                      <span className="text-[#b5afa4]">—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
