import { NotificationsInboxScreen } from '@shared/notifications/inbox-screen';

/**
 * Staff Notices entry (Driver / Bus Attendant / Support / Staff homes and
 * profile): the shared notification inbox — school updates with read
 * state and this phone's alert status, same list every role sees.
 */
export function NoticesView() {
  return <NotificationsInboxScreen />;
}
