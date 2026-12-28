import { Redirect } from 'expo-router';

import { ADMIN_PATHS } from '@admin/navigation';
import type { Href } from 'expo-router';

/** Old My QR link: Admin/Principal now displays the attendance QR. */
export default function Screen() {
  return <Redirect href={ADMIN_PATHS.displayQr as Href} />;
}
