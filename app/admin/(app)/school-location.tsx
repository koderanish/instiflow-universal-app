import { useRouter, type Href } from 'expo-router';
import { View } from 'react-native';

import { ADMIN_PATHS } from '@admin/navigation';
import { SchoolLocationView } from '@staff/components/school-location-view';
import { ThemeProvider as StaffThemeProvider } from '@staff/theme';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Screen } from '@teacher/components/ui/screen';

/** School Location: Admin/Principal sets the hard-geofence point + radius. */
export default function AdminSchoolLocationScreen() {
  const router = useRouter();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href);
  return (
    <Screen scrollable={false} padded={false}>
      <View style={{ paddingHorizontal: 24, paddingTop: 16 }}>
        <AppHeader
          title="School Location"
          subtitle="Staff must be here to mark attendance."
          onBack={back}
        />
      </View>
      <View style={{ flex: 1 }}>
        <StaffThemeProvider>
          <SchoolLocationView hideTitle />
        </StaffThemeProvider>
      </View>
    </Screen>
  );
}
