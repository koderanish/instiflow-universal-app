import { mapLeaveList, type LeaveRequest } from '@teacher/features/leave/model';
import type { ApiClient } from '../client';

/**
 * Leave service:
 * - GET /api/leave-requests?type=student -> leave rows (mapped tolerantly, see features/leave/model)
 * - PUT /api/leave-requests/:id/review { status, remark?, review_note? }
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
  };
}
