import type { MyPayslip } from '@staff/types/staff';
import type { ApiClient } from '../client';

/**
 * Own payroll reads for the signed-in staff member:
 * GET /api/payroll/my -> MyPayslip[] (every status, newest first; [] when
 * no employee row is linked — never an error).
 */
export function createPayService(client: ApiClient) {
  return {
    async mySlips(): Promise<MyPayslip[]> {
      const rows = await client.get<MyPayslip[]>('/payroll/my');
      return Array.isArray(rows) ? rows : [];
    },
  };
}
