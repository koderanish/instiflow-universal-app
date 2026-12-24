import type { PushPlatform } from '@teacher/notifications/rules';
import type { ApiClient } from '../client';

/**
 * Staff push tokens — contract of backend PR #24 (staff-push). Role teacher, admin or super_admin.
 * - POST   /api/teacher/push-token { token, platform: 'ios'|'android', prefs? } -> { success, data }
 * - DELETE /api/teacher/push-token { token }                                    -> { success, data }
 * `token` must be an Expo push token. `prefs` (optional booleans: messages, leave, notices, exams, schedule,
 * quietHours) is left out, so the server defaults apply (everything on, quiet hours 21:00-07:00 IST).
 */
export function createPushService(client: ApiClient) {
  return {
    async register(body: { token: string; platform: PushPlatform }): Promise<void> {
      await client.post<unknown>('/teacher/push-token', body);
    },

    /** The shared client's `delete()` takes no body, but this endpoint reads one. */
    async remove(token: string): Promise<void> {
      await client.request<unknown>({ path: '/teacher/push-token', method: 'DELETE', body: { token } });
    },
  };
}
