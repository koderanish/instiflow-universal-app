import type { DutyWallet, MyDuty } from '@staff/types/staff';
import type { ApiClient } from '../client';

/**
 * Own duties & duty wallet for the signed-in staff member (driver or non-teaching staff):
 * - GET /api/duties/my -> MyDuty[] ([] when unlinked)
 * - GET /api/duties/my/wallet -> DutyWallet
 * - PUT /api/duties/my/:id/accept -> MyDuty
 */
export function createDutiesService(client: ApiClient) {
  return {
    async myDuties(): Promise<MyDuty[]> {
      const rows = await client.get<MyDuty[]>('/duties/my');
      return Array.isArray(rows) ? rows : [];
    },
    async myWallet(): Promise<DutyWallet> {
      const data = await client.get<DutyWallet>('/duties/my/wallet');
      return data ?? { earned: 0, paid: 0, pending_payout: 0, upcoming: 0, completed_count: 0, active_count: 0, entries: [] };
    },
    async acceptDuty(id: number): Promise<MyDuty> {
      return client.put<MyDuty>(`/duties/my/${id}/accept`);
    },
  };
}
