import { Redirect } from 'expo-router';

/** Old My QR link: staff now scan the Principal QR. */
export default function Screen() {
  return <Redirect href="/teacher/(app)/self-attendance" />;
}
