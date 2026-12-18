/**
 * Detects retryable PostgreSQL serialization (40001) and deadlock (40P01) errors across Prisma 7 & @prisma/adapter-pg.
 */
export function isRetryablePgError(error: unknown): boolean {
  const err = error as {
    code?: string;
    originalCode?: string;
    kind?: string;
    message?: string;
    meta?: { code?: string; originalCode?: string };
    cause?: { code?: string; originalCode?: string; kind?: string };
  };

  const candidates = [
    err?.code,
    err?.originalCode,
    err?.meta?.code,
    err?.meta?.originalCode,
    err?.cause?.code,
    err?.cause?.originalCode,
  ];
  if (candidates.some((c) => c === '40001' || c === '40P01' || c === 'P2034')) {
    return true;
  }
  if (err?.kind === 'TransactionWriteConflict' || err?.cause?.kind === 'TransactionWriteConflict') {
    return true;
  }
  return Boolean(
    err?.message &&
    (err.message.includes('40001') ||
      err.message.includes('40P01') ||
      err.message.includes('TransactionWriteConflict')),
  );
}
