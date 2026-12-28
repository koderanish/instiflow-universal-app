import { Redirect } from 'expo-router';

/** Old scan-staff link: staff now scan the Principal QR for themselves. */
export default function Screen() {
  return <Redirect href="/teacher/(app)/self-attendance" />;
}
