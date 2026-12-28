import { Redirect, type Href } from 'expo-router';

import { ADMIN_PATHS } from '@admin/navigation';

/** Old scan-staff link: scan the Principal QR for your own attendance. */
export default function Screen() {
  return <Redirect href={ADMIN_PATHS.scanAttendance as Href} />;
}
