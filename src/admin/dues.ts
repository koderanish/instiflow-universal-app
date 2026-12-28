import { fetchRows, pickNumber, pickText, type AdminRecord } from './api';

/**
 * Collect list source chain. Canonical dues first (fee-engine + legacy,
 * balance > 0 — same equation as dashboard pending). No status filter:
 * overdue/partial rows are still collectable and a status word mismatch
 * must never hide money. If dues come back empty, fall back to the
 * legacy pending fees list and map it to the same row shape, so Collect
 * cannot say "all clear" while the dashboard shows pending.
 */
export async function fetchCollectRows(
  search: string,
  fetcher: typeof fetchRows = fetchRows,
): Promise<AdminRecord[]> {
  const query = search.trim() ? { search: search.trim() } : undefined;
  const dues = await fetcher('/fee-engine/dues', query, undefined, 60_000);
  const payable = dues.filter((row) => (pickNumber(row, ['balance', 'total_outstanding']) ?? 0) > 0);
  if (payable.length > 0 || search.trim()) return payable;

  const legacy = await fetcher('/fees', { status: 'pending', limit: 100 }, undefined, 60_000);
  return legacy
    .map((row) => {
      const amount = pickNumber(row, ['amount', 'total_amount']) ?? 0;
      const paid = pickNumber(row, ['paid_amount', 'amount_paid', 'paid']) ?? 0;
      const balance = pickNumber(row, ['balance', 'due_amount', 'pending_amount']) ?? amount - paid;
      return {
        ...row,
        student_id: pickNumber(row, ['student_id']) ?? undefined,
        student_name: pickText(row, ['student_name', 'full_name', 'name']) ?? 'Student',
        balance,
        total_outstanding: balance,
        items: [
          {
            invoice_id: pickNumber(row, ['id', 'invoice_id']),
            balance,
            due: balance,
          },
        ],
      } satisfies AdminRecord;
    })
    .filter((row) => (pickNumber(row, ['balance']) ?? 0) > 0);
}
