import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { ADMIN_PATHS } from '@admin/navigation';
import { MyQrView } from '@staff/components/my-qr-view';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Screen } from '@teacher/components/ui/screen';

/** Admin My QR: header Back always renders, whatever the QR state. */
export default function AdminMyQrScreen() {
  const router = useRouter();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href);
  return (
    <Screen scrollable={false} padded={false}>
      <View style={{ paddingHorizontal: 24, paddingTop: 16 }}>
        <AppHeader title="My QR" subtitle="Your staff QR for gate attendance." onBack={back} />
      </View>
      <View style={{ flex: 1 }}>
        <MyQrView hideTitle />
      </View>
    </Screen>
  );
}
