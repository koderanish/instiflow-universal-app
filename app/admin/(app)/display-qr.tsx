import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { ADMIN_PATHS } from '@admin/navigation';
import { DisplayAttendanceQrView } from '@staff/components/display-qr-view';
import { ThemeProvider as StaffThemeProvider } from '@staff/theme';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Screen } from '@teacher/components/ui/screen';

/** Display Attendance QR: school location first, then the changing QR for staff. */
export default function AdminDisplayQrScreen() {
  const router = useRouter();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href);
  return (
    <Screen scrollable={false} padded={false}>
      <View style={{ paddingHorizontal: 24, paddingTop: 16 }}>
        <AppHeader
          title="Display Attendance QR"
          subtitle="Set school location first. Then staff scan the QR."
          onBack={back}
        />
      </View>
      <View style={{ flex: 1 }}>
        <StaffThemeProvider>
          <DisplayAttendanceQrView
            hideTitle
            onSetupLocation={() => router.push(ADMIN_PATHS.schoolLocation as Href)}
          />
        </StaffThemeProvider>
      </View>
    </Screen>
  );
}
