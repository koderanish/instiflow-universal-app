import { SelfAttendanceView } from '@staff/components/self-attendance-view';
import { ThemeProvider as StaffThemeProvider } from '@staff/theme';

/** Teacher scans the Principal dynamic QR for own attendance + monthly history. */
export default function TeacherSelfAttendanceScreen() {
  return (
    <StaffThemeProvider>
      <SelfAttendanceView showBackButton />
    </StaffThemeProvider>
  );
}
