import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { ADMIN_PATHS } from '@admin/navigation';
import { SelfAttendanceView } from '@staff/components/self-attendance-view';
import { ThemeProvider as StaffThemeProvider } from '@staff/theme';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Screen } from '@teacher/components/ui/screen';

/** Scan Attendance QR: own check-in/out by scanning the Principal QR. */
export default function AdminScanAttendanceScreen() {
  const router = useRouter();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href);
  return (
    <Screen scrollable={false} padded={false}>
      <View style={{ paddingHorizontal: 24, paddingTop: 16 }}>
        <AppHeader title="Scan Attendance QR" subtitle="Scan the Principal QR." onBack={back} />
      </View>
      <View style={{ flex: 1 }}>
        <StaffThemeProvider>
          <SelfAttendanceView />
        </StaffThemeProvider>
      </View>
    </Screen>
  );
}
