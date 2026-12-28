import { useRouter } from 'expo-router';

import { MyQrView } from '@staff/components/my-qr-view';

export default function Screen() {
  const router = useRouter();
  return (
    <MyQrView
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)/profile')
      }
    />
  );
}
