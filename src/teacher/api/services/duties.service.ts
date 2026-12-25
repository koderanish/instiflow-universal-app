import type { ApiClient } from '../client';

export type DutyStatus = 'assigned' | 'accepted' | 'completed' | 'cancelled';

export interface MyDuty {
  id: number;
  employee_id: number;
  duty_type: string;
  duty_label: string | null;
  duty_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  status: DutyStatus;
  allowance: string | number | null;
  expected_allowance?: string | number | null;
  notes: string | null;
}

/**
 * Own duties for the signed-in teacher:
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
