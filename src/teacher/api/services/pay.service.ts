import type { MyPayslip } from '@teacher/types/models';
import type { ApiClient } from '../client';

/**
 * Own payroll reads for the signed-in teacher:
 * - GET /api/payroll/my -> MyPayslip[] (every status, newest first; [] when
 *   no employee row is linked — never an error)
 * - GET /api/payroll/my/:id -> one slip with breakdown + adjustments (404
 *   unless it belongs to the teacher)
 */
export function createPayService(client: ApiClient) {
  const clean = (rows: MyPayslip[] | undefined): MyPayslip[] => (Array.isArray(rows) ? rows : []);
  return {
    async mySlips(): Promise<MyPayslip[]> {
      return clean(await client.get<MyPayslip[]>('/payroll/my'));
    },
  };
}
