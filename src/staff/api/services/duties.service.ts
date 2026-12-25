import type { MyDuty } from '@staff/types/staff';
import type { ApiClient } from '../client';

/**
 * Own duties for the signed-in staff member (driver or non-teaching staff):
 * - GET /api/duties/my -> MyDuty[] ([] when unlinked)
 * - PUT /api/duties/my/:id/accept -> MyDuty
 */
export function createDutiesService(client: ApiClient) {
  return {
    async myDuties(): Promise<MyDuty[]> {
      const rows = await client.get<MyDuty[]>('/duties/my');
      return Array.isArray(rows) ? rows : [];
    },
    async acceptDuty(id: number): Promise<MyDuty> {
      return client.put<MyDuty>(`/duties/my/${id}/accept`);
    },
  };
}
