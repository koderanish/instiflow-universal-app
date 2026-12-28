import {
  mapLeaveList,
  mapMyLeaveList,
  type LeaveRequest,
  type MyLeaveRequest,
} from '@teacher/features/leave/model';
import type { ApiClient } from '../client';

export interface ApplyLeaveInput {
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
}

/**
 * Leave service:
 * - GET /api/leave-requests?type=student -> student leave rows for review
 * - PUT /api/leave-requests/:id/review { status, remark?, review_note? }
 * - GET /api/leave-requests?type=staff&mine=true -> the teacher's own leave
 *   (rows naming another owner are filtered out in the model)
 * - POST /api/leave-requests { type: 'staff', leave_type, start_date, end_date, reason }
 */
export function createLeaveService(client: ApiClient) {
  return {
    async list(): Promise<LeaveRequest[]> {
      return mapLeaveList(await client.get<unknown>('/leave-requests', { type: 'student' }));
    },

    async review(id: number, body: { status: 'approved' | 'rejected'; remark?: string }): Promise<void> {
      // `review_note` is the name the backend used before `remark`; sending both keeps either version working.
      const payload = body.remark ? { status: body.status, remark: body.remark, review_note: body.remark } : { status: body.status };
      await client.put<unknown>('/leave-requests/' + id + '/review', payload);
    },

    async listMine(myIds: readonly number[]): Promise<MyLeaveRequest[]> {
      return mapMyLeaveList(
        await client.get<unknown>('/leave-requests', { type: 'staff', mine: 'true' }),
        myIds,
      );
    },

    async apply(input: ApplyLeaveInput): Promise<void> {
      await client.post<unknown>('/leave-requests', {
        type: 'staff',
        leave_type: input.leaveType,
        start_date: input.fromDate,
        end_date: input.toDate,
        reason: input.reason,
      });
    },
  };
}
