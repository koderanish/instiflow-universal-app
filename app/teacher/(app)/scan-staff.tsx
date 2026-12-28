import { useRouter } from 'expo-router';

import { ScanStaffView } from '@staff/components/scan-staff-view';

export default function Screen() {
  const router = useRouter();
  return (
    <ScanStaffView
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)/profile')
      }
    />
  );
}
