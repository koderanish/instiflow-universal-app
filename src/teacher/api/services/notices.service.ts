import type { toNoticeBody } from '@teacher/features/communication/compose';
import type { Notice } from '@teacher/types/models';
import type { ApiClient } from '../client';

export interface ParentGroupItem {
  id: number;
  name: string;
  description: string | null;
  member_count: number;
}

export interface ParentForTargeting {
  parent_id: number;
  user_id: number;
  name: string;
  phone: string | null;
  children: string | null;
}

/**
 * Notices service — InstiFlow backend:
 * - GET /api/notices -> Notice[] (institution-scoped)
 * - POST /api/notices -> Notice (teachers with communication.sendNotices)
 * - GET /api/notices/groups -> parent groups list
 * - GET /api/notices/parents?search= -> parents for selective targeting
 */
export function createNoticesService(client: ApiClient) {
  return {
    list(params?: {
      audienceType?: string;
      status?: string;
      category?: string;
      priority?: string;
      limit?: number;
      offset?: number;
    }): Promise<Notice[]> {
      const query: Record<string, string> = {};
      if (params?.audienceType) query.audience_type = params.audienceType;
      if (params?.status) query.status = params.status;
      if (params?.category) query.category = params.category;
      if (params?.priority) query.priority = params.priority;
      if (params?.limit !== undefined) query.limit = String(params.limit);
      if (params?.offset !== undefined) query.offset = String(params.offset);
      return client.get<Notice[]>('/notices', query).then((rows) => rows ?? []);
    },

    /** Posts a notice. Needs the communication.sendNotices permission. */
    create(body: ReturnType<typeof toNoticeBody>): Promise<Notice> {
      return client.post<Notice>('/notices', body);
    },

    /** GET /api/notices/groups — predefined parent groups for this school. */
    listGroups(): Promise<ParentGroupItem[]> {
      return client.get<ParentGroupItem[]>('/notices/groups').then((rows) => rows ?? []);
    },

    /** GET /api/notices/parents?search=&limit= — search parents for selective targeting. */
    searchParents(search?: string, limit = 50): Promise<ParentForTargeting[]> {
      const query: Record<string, string> = { limit: String(limit) };
      if (search?.trim()) query.search = search.trim();
      return client.get<ParentForTargeting[]>('/notices/parents', query).then((rows) => rows ?? []);
    },
  };
}
