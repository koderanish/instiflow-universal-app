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

export interface DutyWalletEntry {
  id: number;
  duty_type: string;
  duty_label: string;
  duty_date: string;
  status: DutyStatus;
  amount: number;
  payout_status: 'paid' | 'pending_payout' | 'upcoming' | 'none';
  payroll_month: string;
}

export interface DutyWallet {
  earned: number;
  paid: number;
  pending_payout: number;
  upcoming: number;
  completed_count: number;
  active_count: number;
  entries: DutyWalletEntry[];
}

/**
 * Own duties & duty wallet for the signed-in teacher:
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
